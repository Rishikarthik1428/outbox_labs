'use client';

import { useState } from 'react';
import Papa from 'papaparse';
import { campaignApi, ScheduleCampaignRequest } from '@/lib/api';

interface ComposeEmailProps {
    onSuccess: () => void;
}

export default function ComposeEmail({ onSuccess }: ComposeEmailProps) {
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [senderEmail, setSenderEmail] = useState('');
    const [recipients, setRecipients] = useState<string[]>([]);
    const [startTime, setStartTime] = useState('');
    const [delaySeconds, setDelaySeconds] = useState(10);
    const [hourlyLimit, setHourlyLimit] = useState(50);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const handleCSVUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        Papa.parse(file, {
            header: true,
            complete: (results) => {
                const emails = results.data
                    .map((row: any) => row.email || row.Email || row.EMAIL)
                    .filter((email) => email && isValidEmail(email));

                setRecipients(emails);
                setError('');
            },
            error: (err) => {
                setError(`CSV parsing error: ${err.message}`);
            },
        });
    };

    const isValidEmail = (email: string): boolean => {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        // Validation
        if (!subject || !body || !senderEmail || recipients.length === 0 || !startTime) {
            setError('Please fill in all required fields');
            return;
        }

        if (!isValidEmail(senderEmail)) {
            setError('Invalid sender email address');
            return;
        }

        if (delaySeconds < 1) {
            setError('Delay must be at least 1 second');
            return;
        }

        if (hourlyLimit < 1) {
            setError('Hourly limit must be at least 1');
            return;
        }

        setLoading(true);

        try {
            const data: ScheduleCampaignRequest = {
                subject,
                body,
                senderEmail,
                recipients,
                startTime: new Date(startTime).toISOString(),
                delaySeconds,
                hourlyLimit,
            };

            const response = await campaignApi.schedule(data);
            setSuccess(`Campaign scheduled successfully! ${response.data.jobsCreated} emails queued.`);

            // Reset form
            setSubject('');
            setBody('');
            setRecipients([]);
            setStartTime('');

            // Notify parent
            setTimeout(() => {
                onSuccess();
                setSuccess('');
            }, 2000);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Failed to schedule campaign');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-lg p-6 border border-gray-200 dark:border-slate-700">
            <h2 className="text-2xl font-bold mb-6 text-gray-900 dark:text-white">Compose Email Campaign</h2>

            <form onSubmit={handleSubmit} className="space-y-6">
                {/* Subject */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Subject *
                    </label>
                    <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white"
                        placeholder="Enter email subject"
                        required
                    />
                </div>

                {/* Body */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Body *
                    </label>
                    <textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        rows={6}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white"
                        placeholder="Enter email body (HTML supported)"
                        required
                    />
                </div>

                {/* Sender Email */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Sender Email *
                    </label>
                    <input
                        type="email"
                        value={senderEmail}
                        onChange={(e) => setSenderEmail(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white"
                        placeholder="sender@example.com"
                        required
                    />
                </div>

                {/* CSV Upload */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Recipients (CSV Upload) *
                    </label>
                    <input
                        type="file"
                        accept=".csv"
                        onChange={handleCSVUpload}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 dark:file:bg-blue-900/30 dark:file:text-blue-400"
                    />
                    {recipients.length > 0 && (
                        <p className="mt-2 text-sm text-green-600 dark:text-green-400">
                            ✓ {recipients.length} valid email(s) loaded
                        </p>
                    )}
                </div>

                {/* Start Time */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Start Time *
                    </label>
                    <input
                        type="datetime-local"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white"
                        required
                    />
                </div>

                {/* Delay Between Emails */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Delay Between Emails (seconds) *
                    </label>
                    <input
                        type="number"
                        value={delaySeconds}
                        onChange={(e) => setDelaySeconds(parseInt(e.target.value))}
                        min="1"
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white"
                        required
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        Time to wait between sending each email
                    </p>
                </div>

                {/* Hourly Limit */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        Hourly Limit *
                    </label>

                    <input
                        type="number"
                        min={1}
                        value={hourlyLimit === null ? "" : hourlyLimit}
                        onChange={(e) => {
                            const value = e.target.value;
                            setHourlyLimit(value === "" ? null : Number(value));
                        }}
                        className="w-full px-4 py-2 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white"
                        required
                    />

                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        Maximum emails to send per hour from this sender
                    </p>
                </div>


                {/* Error Message */}
                {error && (
                    <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
                    </div>
                )}

                {/* Success Message */}
                {success && (
                    <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
                        <p className="text-sm text-green-600 dark:text-green-400">{success}</p>
                    </div>
                )}

                {/* Submit Button */}
                <button
                    type="submit"
                    disabled={loading || recipients.length === 0}
                    className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-semibold rounded-lg hover:from-blue-700 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:shadow-lg"
                >
                    {loading ? (
                        <span className="flex items-center justify-center gap-2">
                            <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                            Scheduling...
                        </span>
                    ) : (
                        'Schedule Campaign'
                    )}
                </button>
            </form>
        </div>
    );
}
