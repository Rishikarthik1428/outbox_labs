import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Auth API
export const authApi = {
    getMe: () => api.get('/api/auth/me'),
    logout: () => api.post('/api/auth/logout'),
};

// Campaign API
export interface ScheduleCampaignRequest {
    subject: string;
    body: string;
    senderEmail: string;
    recipients: string[];
    startTime: string;
    delaySeconds: number;
    hourlyLimit: number;
}

export const campaignApi = {
    schedule: (data: ScheduleCampaignRequest) => api.post('/api/campaigns/schedule', data),
    getScheduled: () => api.get('/api/campaigns/scheduled'),
    getSent: () => api.get('/api/campaigns/sent'),
    getCampaign: (id: string) => api.get(`/api/campaigns/${id}`),
    cancel: (id: string) => api.post(`/api/campaigns/${id}/cancel`),
};
