import { Worker, Job } from 'bullmq';
import redisConnection from '../config/redis';
import prisma from '../config/database';
import { sendEmail, initializeEmailService } from '../services/emailService';
import {
    checkRateLimit,
    incrementRateLimit,
    getDelayToNextHour,
    getCurrentCount,
} from '../services/rateLimitService';
import { EmailJobData } from '../queues/emailQueue';

/**
 * Email Worker Process
 * 
 * Responsibilities:
 * 1. Process email jobs from BullMQ queue
 * 2. Enforce idempotency (never send same email twice)
 * 3. Apply per-sender hourly rate limiting
 * 4. Reschedule jobs when rate limit exceeded
 * 5. Log all sends and failures
 * 6. Update campaign progress
 */

const CONCURRENCY = 5; // Process 5 emails concurrently
const MIN_DELAY_MS = 100; // Minimum 100ms between emails

async function processEmailJob(job: Job<EmailJobData>) {
    const { jobId, campaignId, recipientEmail, senderEmail, subject, body, hourlyLimit } = job.data;

    console.log(`📨 Processing job ${job.id} for ${recipientEmail}`);

    // Idempotency check: prevent duplicate sends
    const existingLog = await prisma.emailLog.findUnique({
        where: { jobId },
    });

    if (existingLog) {
        console.log(`✅ Email already sent for job ${jobId}, skipping (idempotency)`);
        await updateJobStatus(jobId, 'sent');
        return { skipped: true, reason: 'already_sent' };
    }

    // Rate limit check: ensure sender hasn't exceeded hourly limit
    const canSend = await checkRateLimit(senderEmail, hourlyLimit);
    const currentCount = await getCurrentCount(senderEmail);

    if (!canSend) {
        // Rate limit exceeded - reschedule to next hour
        const delayMs = getDelayToNextHour();
        const nextAttemptTime = new Date(Date.now() + delayMs);

        console.log(
            `⏳ Rate limit exceeded for ${senderEmail} (${currentCount}/${hourlyLimit}). ` +
            `Rescheduling to ${nextAttemptTime.toISOString()}`
        );

        // Move job to delayed state
        await job.moveToDelayed(Date.now() + delayMs, job.token!);

        // Update job status
        await updateJobStatus(jobId, 'rescheduled');

        return {
            rescheduled: true,
            nextAttempt: nextAttemptTime,
            currentCount,
            hourlyLimit,
        };
    }

    // Send email
    try {
        console.log(`📧 Sending email to ${recipientEmail} (${currentCount + 1}/${hourlyLimit})`);

        const result = await sendEmail({
            to: recipientEmail,
            from: senderEmail,
            subject,
            body,
        });

        // Log success
        await prisma.emailLog.create({
            data: {
                jobId,
                success: true,
                messageId: result.messageId,
                previewUrl: result.previewUrl,
            },
        });

        // Increment rate limit counter
        const newCount = await incrementRateLimit(senderEmail);

        // Update job status
        await updateJobStatus(jobId, 'sent');

        // Update campaign progress
        await updateCampaignProgress(campaignId);

        console.log(`✅ Email sent successfully to ${recipientEmail} (${newCount}/${hourlyLimit})`);

        return {
            sent: true,
            messageId: result.messageId,
            previewUrl: result.previewUrl,
            rateLimit: { current: newCount, limit: hourlyLimit },
        };
    } catch (error: any) {
        // Handle failure
        console.error(`❌ Failed to send email to ${recipientEmail}:`, error.message);

        // Log failure
        await prisma.emailLog.create({
            data: {
                jobId,
                success: false,
                error: error.message,
            },
        });

        // Update job status
        await updateJobStatus(jobId, 'failed');

        // Update campaign progress
        await updateCampaignProgress(campaignId);

        // Re-throw to let BullMQ handle retry logic
        throw error;
    }
}

/**
 * Update job status in database
 */
async function updateJobStatus(jobId: string, status: string): Promise<void> {
    await prisma.emailJob.update({
        where: { id: jobId },
        data: {
            status,
            attempts: { increment: 1 },
            updatedAt: new Date(),
        },
    });
}

/**
 * Update campaign progress counters
 */
async function updateCampaignProgress(campaignId: string): Promise<void> {
    const jobs = await prisma.emailJob.findMany({
        where: { campaignId },
        select: { status: true },
    });

    const sentCount = jobs.filter((j) => j.status === 'sent').length;
    const failedCount = jobs.filter((j) => j.status === 'failed').length;
    const totalCount = jobs.length;

    let campaignStatus = 'processing';
    if (sentCount + failedCount === totalCount) {
        campaignStatus = failedCount === totalCount ? 'failed' : 'completed';
    }

    await prisma.emailCampaign.update({
        where: { id: campaignId },
        data: {
            sentJobs: sentCount,
            failedJobs: failedCount,
            status: campaignStatus,
            updatedAt: new Date(),
        },
    });
}

/**
 * Initialize and start the worker
 */
async function startWorker() {
    // Initialize email service first
    await initializeEmailService();

    const worker = new Worker<EmailJobData>(
        'email-sending',
        processEmailJob,
        {
            connection: redisConnection,
            concurrency: CONCURRENCY,
            limiter: {
                max: 10, // Max 10 jobs per duration
                duration: 1000, // Per second (enforces minimum delay)
            },
        }
    );

    worker.on('completed', (job, result) => {
        if (result.skipped) {
            console.log(`⏭️  Job ${job.id} skipped (already processed)`);
        } else if (result.rescheduled) {
            console.log(`⏰ Job ${job.id} rescheduled to ${result.nextAttempt}`);
        } else {
            console.log(`✅ Job ${job.id} completed successfully`);
        }
    });

    worker.on('failed', (job, err) => {
        console.error(`❌ Job ${job?.id} failed after ${job?.attemptsMade} attempts:`, err.message);
    });

    worker.on('error', (err) => {
        console.error('❌ Worker error:', err);
    });

    console.log('🚀 Email worker started');
    console.log(`⚙️  Concurrency: ${CONCURRENCY}`);
    console.log(`⏱️  Min delay: ${MIN_DELAY_MS}ms`);
    console.log('📡 Listening for jobs...');

    return worker;
}

// Start the worker if this file is run directly
if (require.main === module) {
    startWorker().catch((error) => {
        console.error('❌ Failed to start worker:', error);
        process.exit(1);
    });
}

export default startWorker;
