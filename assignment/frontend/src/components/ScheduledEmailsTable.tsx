'use client';

import { useEffect, useState } from 'react';
import { campaignApi } from '@/lib/api';
import { format } from 'date-fns';

interface Campaign {
    id: string;
    subject: string;
    senderEmail: string;
    startTime: string;
    totalJobs: number;
    sentJobs: number;
    failedJobs: number;
    status: string;
    progress: number;
}

export default function ScheduledEmailsTable() {
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [cancelingId, setCancelingId] = useState<string | null>(null);

    const fetchCampaigns = async () => {
        try {
            setLoading(true);
            const response = await campaignApi.getScheduled();
            setCampaigns(response.data.campaigns);
            setError('');
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to fetch campaigns');
        } finally {
            setLoading(false);
        }
    };

    const handleCancelCampaign = async (campaignId: string) => {
        if (!confirm('Are you sure you want to stop this campaign? Pending emails will be canceled.')) {
            return;
        }

        setCancelingId(campaignId);
        try {
            await campaignApi.cancel(campaignId);
            // Refresh the campaigns list
            await fetchCampaigns();
            alert('Campaign stopped successfully!');
        } catch (err: any) {
            alert(err.response?.data?.error || 'Failed to stop campaign');
        } finally {
            setCancelingId(null);
        }
    };

    useEffect(() => {
        fetchCampaigns();

        // Auto-refresh every 5 seconds
        const interval = setInterval(fetchCampaigns, 5000);
        return () => clearInterval(interval);
    }, []);

    if (loading && campaigns.length === 0) {
        return (
            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg p-6 border border-gray-200 dark:border-slate-700">
                <div className="animate-pulse space-y-4">
                    <div className="h-4 bg-gray-200 dark:bg-slate-700 rounded w-1/4"></div>
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-16 bg-gray-200 dark:bg-slate-700 rounded"></div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg p-6 border border-gray-200 dark:border-slate-700">
                <div className="text-center py-8">
                    <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-8 h-8 text-red-600 dark:text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <p className="text-red-600 dark:text-red-400 mb-4">{error}</p>
                    <button
                        onClick={fetchCampaigns}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    if (campaigns.length === 0) {
        return (
            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg p-6 border border-gray-200 dark:border-slate-700">
                <div className="text-center py-12">
                    <div className="w-16 h-16 bg-gray-100 dark:bg-slate-700 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                        </svg>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">No scheduled campaigns</h3>
                    <p className="text-gray-600 dark:text-gray-400">Create your first email campaign to get started</p>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-gray-200 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead className="bg-gray-50 dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Subject
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Sender
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Start Time
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Progress
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Status
                            </th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                                Action
                            </th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-slate-700">
                        {campaigns.map((campaign) => (
                            <tr key={campaign.id} className="hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-colors">
                                <td className="px-6 py-4">
                                    <div className="text-sm font-medium text-gray-900 dark:text-white">
                                        {campaign.subject}
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="text-sm text-gray-600 dark:text-gray-400">
                                        {campaign.senderEmail}
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="text-sm text-gray-600 dark:text-gray-400">
                                        {format(new Date(campaign.startTime), 'MMM dd, yyyy HH:mm')}
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center gap-3">
                                        <div className="flex-1 bg-gray-200 dark:bg-slate-700 rounded-full h-2 max-w-[120px]">
                                            <div
                                                className="bg-gradient-to-r from-blue-600 to-purple-600 h-2 rounded-full transition-all duration-500"
                                                style={{ width: `${campaign.progress}%` }}
                                            ></div>
                                        </div>
                                        <span className="text-sm text-gray-600 dark:text-gray-400 min-w-[80px]">
                                            {campaign.sentJobs}/{campaign.totalJobs}
                                        </span>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <span
                                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${campaign.status === 'completed'
                                                ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                                                : campaign.status === 'processing'
                                                    ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400'
                                                    : campaign.status === 'canceled'
                                                        ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                                                        : 'bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400'
                                            }`}
                                    >
                                        {campaign.status}
                                    </span>
                                </td>
                                <td className="px-6 py-4">
                                    {campaign.status === 'pending' || campaign.status === 'processing' ? (
                                        <button
                                            onClick={() => handleCancelCampaign(campaign.id)}
                                            disabled={cancelingId === campaign.id}
                                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                                cancelingId === campaign.id
                                                    ? 'bg-gray-200 text-gray-500 dark:bg-slate-700 dark:text-gray-500 cursor-not-allowed'
                                                    : 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 dark:hover:bg-red-900/50'
                                            }`}
                                        >
                                            {cancelingId === campaign.id ? 'Stopping...' : 'Stop'}
                                        </button>
                                    ) : (
                                        <span className="text-sm text-gray-500 dark:text-gray-400">-</span>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
