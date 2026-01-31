import { Queue } from 'bullmq';
import redisConnection from '../config/redis';

export interface EmailJobData {
    jobId: string;
    campaignId: string;
    recipientEmail: string;
    subject: string;
    body: string;
    senderEmail: string;
    hourlyLimit: number;
}

/**
 * BullMQ queue for email sending
 * Configured with persistence, retries, and job cleanup
 */
export const emailQueue = new Queue<EmailJobData>('email-sending', {
    connection: redisConnection,
    defaultJobOptions: {
        attempts: 3, // Retry failed jobs up to 3 times
        backoff: {
            type: 'exponential',
            delay: 2000, // Start with 2s, then 4s, then 8s
        },
        removeOnComplete: {
            count: 1000, // Keep last 1000 completed jobs for debugging
            age: 24 * 3600, // Remove after 24 hours
        },
        removeOnFail: {
            count: 5000, // Keep last 5000 failed jobs for analysis
        },
    },
});

emailQueue.on('error', (err) => {
    console.error('❌ Email queue error:', err);
});

console.log('✅ Email queue initialized');

export default emailQueue;
