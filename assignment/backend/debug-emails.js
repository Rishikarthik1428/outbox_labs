const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function checkEmails() {
    try {
        console.log('=== Checking EmailCampaigns ===');
        const campaigns = await prisma.emailCampaign.findMany({
            include: {
                _count: { select: { jobs: true } }
            }
        });
        console.log('Campaigns:', JSON.stringify(campaigns, null, 2));

        console.log('\n=== Checking EmailJobs ===');
        const jobs = await prisma.emailJob.findMany({
            take: 10
        });
        console.log('Jobs:', JSON.stringify(jobs, null, 2));

        console.log('\n=== Checking EmailLogs ===');
        const logs = await prisma.emailLog.findMany({
            take: 10
        });
        console.log('Logs:', JSON.stringify(logs, null, 2));

        console.log('\n=== Summary ===');
        console.log('Total campaigns:', campaigns.length);
        console.log('Total jobs:', jobs.length);
        console.log('Total email logs:', logs.length);
        
        if (logs.length > 0) {
            const successCount = logs.filter(l => l.success).length;
            const failedCount = logs.filter(l => !l.success).length;
            console.log('Sent successfully:', successCount);
            console.log('Failed:', failedCount);
            
            const failedLogs = logs.filter(l => !l.success);
            if (failedLogs.length > 0) {
                console.log('\nFailed emails:');
                failedLogs.forEach(log => {
                    console.log(`- ${log.jobId}: ${log.error}`);
                });
            }
        }

        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

checkEmails();
