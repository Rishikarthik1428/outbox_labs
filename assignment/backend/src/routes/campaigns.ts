import { Router, Request, Response } from 'express';
import prisma from '../config/database';
import { emailQueue } from '../queues/emailQueue';
import { isAuthenticated } from '../middleware/auth';

const router = Router();

// All routes require authentication
router.use(isAuthenticated);

/**
 * POST /api/campaigns/schedule
 * Schedule a new email campaign
 */
router.post('/schedule', async (req: Request, res: Response) => {
    try {
        const {
            subject,
            body,
            senderEmail,
            recipients,
            startTime,
            delaySeconds,
            hourlyLimit,
        } = req.body;

        // Validation
        if (!subject || !body || !senderEmail || !recipients || !startTime || !delaySeconds || !hourlyLimit) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        if (!Array.isArray(recipients) || recipients.length === 0) {
            return res.status(400).json({ error: 'Recipients must be a non-empty array' });
        }

        if (hourlyLimit < 1) {
            return res.status(400).json({ error: 'Hourly limit must be at least 1' });
        }

        const user = req.user as any;
        const startDate = new Date(startTime);

        if (isNaN(startDate.getTime())) {
            return res.status(400).json({ error: 'Invalid start time' });
        }

        // Create campaign
        const campaign = await prisma.emailCampaign.create({
            data: {
                userId: user.id,
                subject,
                body,
                senderEmail,
                startTime: startDate,
                delaySeconds,
                hourlyLimit,
                totalJobs: recipients.length,
                status: 'pending',
            },
        });

        console.log(`📋 Created campaign ${campaign.id} with ${recipients.length} recipients`);

        // Create jobs for each recipient
        const jobs = [];
        const now = Date.now();
        const startTimeMs = startDate.getTime();

        for (let i = 0; i < recipients.length; i++) {
            const recipientEmail = recipients[i];
            const scheduledAt = new Date(startTimeMs + i * delaySeconds * 1000);
            const delayMs = Math.max(0, scheduledAt.getTime() - now);

            // Create job in database
            const emailJob = await prisma.emailJob.create({
                data: {
                    campaignId: campaign.id,
                    recipientEmail,
                    scheduledAt,
                    status: 'pending',
                },
            });

            // Add job to BullMQ queue
            const bullJob = await emailQueue.add(
                `email-${emailJob.id}`,
                {
                    jobId: emailJob.id,
                    campaignId: campaign.id,
                    recipientEmail,
                    subject,
                    body,
                    senderEmail,
                    hourlyLimit,
                },
                {
                    delay: delayMs,
                    jobId: emailJob.id, // Use database job ID as BullMQ job ID for idempotency
                }
            );

            // Update job with BullMQ job ID
            await prisma.emailJob.update({
                where: { id: emailJob.id },
                data: { bullJobId: bullJob.id },
            });

            jobs.push({
                id: emailJob.id,
                recipientEmail,
                scheduledAt,
                delayMs,
            });
        }

        // Update campaign status
        await prisma.emailCampaign.update({
            where: { id: campaign.id },
            data: { status: 'processing' },
        });

        console.log(`✅ Scheduled ${jobs.length} jobs for campaign ${campaign.id}`);

        res.json({
            success: true,
            campaignId: campaign.id,
            jobsCreated: jobs.length,
            campaign: {
                id: campaign.id,
                subject,
                totalJobs: jobs.length,
                startTime: startDate,
                status: 'processing',
            },
        });
    } catch (error: any) {
        console.error('❌ Error scheduling campaign:', error);
        res.status(500).json({ error: 'Failed to schedule campaign', details: error.message });
    }
});

/**
 * GET /api/campaigns/scheduled
 * Get all scheduled campaigns for current user
 */
router.get('/scheduled', async (req: Request, res: Response) => {
    try {
        const user = req.user as any;

        const campaigns = await prisma.emailCampaign.findMany({
            where: {
                userId: user.id,
                status: { in: ['pending', 'processing'] },
            },
            include: {
                _count: {
                    select: { jobs: true },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        const campaignsWithProgress = campaigns.map((campaign) => ({
            id: campaign.id,
            subject: campaign.subject,
            senderEmail: campaign.senderEmail,
            startTime: campaign.startTime,
            totalJobs: campaign.totalJobs,
            sentJobs: campaign.sentJobs,
            failedJobs: campaign.failedJobs,
            status: campaign.status,
            createdAt: campaign.createdAt,
            progress: campaign.totalJobs > 0
                ? Math.round((campaign.sentJobs / campaign.totalJobs) * 100)
                : 0,
        }));

        res.json({ campaigns: campaignsWithProgress });
    } catch (error: any) {
        console.error('❌ Error fetching scheduled campaigns:', error);
        res.status(500).json({ error: 'Failed to fetch campaigns', details: error.message });
    }
});

/**
 * GET /api/campaigns/sent
 * Get all sent emails for current user
 */
router.get('/sent', async (req: Request, res: Response) => {
    try {
        const user = req.user as any;

        const logs = await prisma.emailLog.findMany({
            where: {
                job: {
                    campaign: {
                        userId: user.id,
                    },
                },
            },
            include: {
                job: {
                    include: {
                        campaign: {
                            select: {
                                subject: true,
                                senderEmail: true,
                            },
                        },
                    },
                },
            },
            orderBy: { sentAt: 'desc' },
            take: 100, // Limit to last 100 sent emails
        });

        const sentEmails = logs.map((log) => ({
            id: log.id,
            recipientEmail: log.job.recipientEmail,
            subject: log.job.campaign.subject,
            senderEmail: log.job.campaign.senderEmail,
            sentAt: log.sentAt,
            success: log.success,
            error: log.error,
            messageId: log.messageId,
            previewUrl: log.previewUrl,
        }));

        res.json({ emails: sentEmails });
    } catch (error: any) {
        console.error('❌ Error fetching sent emails:', error);
        res.status(500).json({ error: 'Failed to fetch sent emails', details: error.message });
    }
});

/**
 * GET /api/campaigns/:id
 * Get campaign details with all jobs
 */
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user as any;
        const { id } = req.params;

        const campaign = await prisma.emailCampaign.findFirst({
            where: {
                id,
                userId: user.id,
            },
            include: {
                jobs: {
                    include: {
                        log: true,
                    },
                    orderBy: { scheduledAt: 'asc' },
                },
            },
        });

        if (!campaign) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        res.json({ campaign });
    } catch (error: any) {
        console.error('❌ Error fetching campaign:', error);
        res.status(500).json({ error: 'Failed to fetch campaign', details: error.message });
    }
});

/**
 * POST /api/campaigns/:id/cancel
 * Cancel a scheduled campaign and remove pending jobs
 */
router.post('/:id/cancel', async (req: Request, res: Response) => {
    try {
        const user = req.user as any;
        const { id } = req.params;

        // Verify campaign exists and belongs to user
        const campaign = await prisma.emailCampaign.findFirst({
            where: {
                id,
                userId: user.id,
            },
            include: {
                jobs: true,
            },
        });

        if (!campaign) {
            return res.status(404).json({ error: 'Campaign not found' });
        }

        // Only allow canceling pending/processing campaigns
        if (campaign.status === 'completed') {
            return res.status(400).json({ error: 'Cannot cancel completed campaign' });
        }

        // Remove all pending jobs from BullMQ queue
        let canceledCount = 0;
        for (const job of campaign.jobs) {
            if (job.status === 'pending' || job.status === 'scheduled') {
                try {
                    const bullJob = await emailQueue.getJob(job.id);
                    if (bullJob) {
                        await bullJob.remove();
                        canceledCount++;
                    }
                } catch (err) {
                    console.warn(`⚠️  Could not remove job ${job.id} from queue:`, err);
                }
            }
        }

        // Update all pending jobs to 'canceled' status
        await prisma.emailJob.updateMany({
            where: {
                campaignId: id,
                status: { in: ['pending', 'scheduled'] },
            },
            data: {
                status: 'canceled',
            },
        });

        // Update campaign status to 'canceled'
        const updatedCampaign = await prisma.emailCampaign.update({
            where: { id },
            data: {
                status: 'canceled',
            },
        });

        console.log(`🛑 Campaign ${id} canceled. Removed ${canceledCount} jobs from queue.`);

        res.json({
            success: true,
            message: `Campaign canceled successfully. ${canceledCount} pending jobs removed.`,
            campaign: {
                id: updatedCampaign.id,
                status: updatedCampaign.status,
                canceledJobs: canceledCount,
            },
        });
    } catch (error: any) {
        console.error('❌ Error canceling campaign:', error);
        res.status(500).json({ error: 'Failed to cancel campaign', details: error.message });
    }
});

/**
 * GET /api/campaigns
 * Get all campaigns for current user
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = req.user as any;

        const campaigns = await prisma.emailCampaign.findMany({
            where: { userId: user.id },
            orderBy: { createdAt: 'desc' },
        });

        res.json({ campaigns });
    } catch (error: any) {
        console.error('❌ Error fetching campaigns:', error);
        res.status(500).json({ error: 'Failed to fetch campaigns', details: error.message });
    }
});

export default router;
