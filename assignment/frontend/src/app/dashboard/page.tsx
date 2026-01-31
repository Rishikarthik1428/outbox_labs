'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import ComposeEmail from '@/components/ComposeEmail';
import ScheduledEmailsTable from '@/components/ScheduledEmailsTable';
import SentEmailsTable from '@/components/SentEmailsTable';

interface User {
    id: string;
    email: string;
    name: string;
}

export default function Dashboard() {
    const router = useRouter();
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'scheduled' | 'sent'>('scheduled');
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        checkAuth();
    }, []);

    const checkAuth = async () => {
        try {
            const response = await authApi.getMe();
            setUser(response.data.user);
        } catch (error) {
            router.push('/');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        try {
            await authApi.logout();
            router.push('/');
        } catch (error) {
            console.error('Logout failed:', error);
        }
    };

    const handleCampaignSuccess = () => {
        setRefreshKey((prev) => prev + 1);
        setActiveTab('scheduled');
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
            {/* Header */}
            <header className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm border-b border-gray-200 dark:border-slate-700 sticky top-0 z-10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                                Email Scheduler
                            </h1>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                                Production-grade email scheduling system
                            </p>
                        </div>

                        {user && (
                            <div className="flex items-center gap-4">
                                <div className="text-right">
                                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                                        {user.name}
                                    </p>
                                    <p className="text-xs text-gray-600 dark:text-gray-400">
                                        {user.email}
                                    </p>
                                </div>
                                <button
                                    onClick={handleLogout}
                                    className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white border border-gray-300 dark:border-slate-600 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
                                >
                                    Logout
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Main Content */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Compose Email Section */}
                    <div className="lg:col-span-1">
                        <ComposeEmail onSuccess={handleCampaignSuccess} />
                    </div>

                    {/* Campaigns Section */}
                    <div className="lg:col-span-2 space-y-6">
                        {/* Tabs */}
                        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-gray-200 dark:border-slate-700 p-1">
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setActiveTab('scheduled')}
                                    className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all duration-200 ${activeTab === 'scheduled'
                                            ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-md'
                                            : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700'
                                        }`}
                                >
                                    Scheduled Emails
                                </button>
                                <button
                                    onClick={() => setActiveTab('sent')}
                                    className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all duration-200 ${activeTab === 'sent'
                                            ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-md'
                                            : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700'
                                        }`}
                                >
                                    Sent Emails
                                </button>
                            </div>
                        </div>

                        {/* Table Content */}
                        <div key={refreshKey}>
                            {activeTab === 'scheduled' ? (
                                <ScheduledEmailsTable />
                            ) : (
                                <SentEmailsTable />
                            )}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
