import nodemailer, { Transporter } from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

let transporter: Transporter;

/**
 * Initialize email service with SMTP configuration
 * Uses Ethereal (fake SMTP) for testing if no SMTP credentials provided
 */
export async function initializeEmailService(): Promise<void> {
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        // Production SMTP
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: parseInt(process.env.SMTP_PORT || '587'),
            secure: process.env.SMTP_PORT === '465', // true for 465, false for other ports
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
        });
        console.log('✅ Email service initialized with production SMTP');
    } else {
        // Ethereal for testing
        const testAccount = await nodemailer.createTestAccount();
        transporter = nodemailer.createTransport({
            host: 'smtp.ethereal.email',
            port: 587,
            secure: false,
            auth: {
                user: testAccount.user,
                pass: testAccount.pass,
            },
        });
        console.log('✅ Email service initialized with Ethereal SMTP');
        console.log('📧 Ethereal account:', testAccount.user);
        console.log('🔗 View emails at: https://ethereal.email/messages');
    }
}

/**
 * Send an email
 */
export async function sendEmail(options: {
    to: string;
    from: string;
    subject: string;
    body: string;
}): Promise<{ messageId: string; previewUrl: string | null }> {
    if (!transporter) {
        throw new Error('Email service not initialized. Call initializeEmailService() first.');
    }

    const info = await transporter.sendMail({
        from: options.from,
        to: options.to,
        subject: options.subject,
        html: options.body,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);

    if (previewUrl) {
        console.log('📧 Email preview URL:', previewUrl);
    }

    return {
        messageId: info.messageId,
        previewUrl: previewUrl || null,
    };
}

/**
 * Verify SMTP connection
 */
export async function verifyEmailService(): Promise<boolean> {
    if (!transporter) {
        return false;
    }

    try {
        await transporter.verify();
        return true;
    } catch (error) {
        console.error('❌ Email service verification failed:', error);
        return false;
    }
}
