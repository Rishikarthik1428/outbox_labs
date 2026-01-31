# Email Scheduler - Production-Grade Email Scheduling System

A robust email scheduling system built with TypeScript, Express, PostgreSQL, BullMQ, Redis, Next.js, and Tailwind CSS.

## 🚀 Features

- **Smart Scheduling**: Schedule thousands of emails with custom delays and hourly rate limits
- **Persistent Queues**: Jobs survive server restarts using Redis persistence
- **Idempotency**: Emails are never sent twice, even on retry
- **Rate Limiting**: Per-sender hourly limits with automatic rescheduling
- **Google OAuth**: Secure authentication
- **Real-time Dashboard**: Monitor scheduled and sent emails
- **CSV Upload**: Bulk recipient management
- **Ethereal SMTP**: Built-in test email preview

## 📁 Project Structure

```
email-scheduler/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma          # Database schema
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.ts        # Prisma client
│   │   │   ├── passport.ts        # Google OAuth config
│   │   │   └── redis.ts           # Redis connection
│   │   ├── middleware/
│   │   │   └── auth.ts            # Auth middleware
│   │   ├── queues/
│   │   │   └── emailQueue.ts      # BullMQ queue setup
│   │   ├── routes/
│   │   │   ├── auth.ts            # Auth endpoints
│   │   │   └── campaigns.ts       # Campaign endpoints
│   │   ├── services/
│   │   │   ├── emailService.ts    # Nodemailer setup
│   │   │   └── rateLimitService.ts # Rate limiting logic
│   │   ├── workers/
│   │   │   └── emailWorker.ts     # BullMQ worker process
│   │   └── index.ts               # Express server
│   ├── package.json
│   └── .env
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── dashboard/
    │   │   │   └── page.tsx       # Dashboard page
    │   │   ├── layout.tsx         # Root layout
    │   │   ├── page.tsx           # Landing page
    │   │   └── globals.css        # Global styles
    │   ├── components/
    │   │   ├── ComposeEmail.tsx   # Email composition form
    │   │   ├── ScheduledEmailsTable.tsx
    │   │   └── SentEmailsTable.tsx
    │   └── lib/
    │       └── api.ts             # API client
    ├── package.json
    └── .env.local
```

## 🏗️ Architecture

### How Scheduling Works

1. **User submits campaign** via frontend with subject, body, recipients, start time, delay, and hourly limit
2. **API creates campaign** in PostgreSQL and generates individual `EmailJob` records
3. **Jobs added to BullMQ** queue with calculated delays based on start time and recipient index
4. **Worker processes jobs** with configurable concurrency (default: 5 concurrent emails)
5. **Rate limiting enforced** per sender using Redis counters (key: `rate_limit:{email}:{hour}`)
6. **If limit exceeded**, job automatically rescheduled to next hour window
7. **Email sent via Nodemailer** (Ethereal for testing, configurable SMTP for production)
8. **Success/failure logged** in `EmailLog` table with message ID and preview URL

### Persistence & Restart Safety

- **BullMQ stores jobs in Redis** with persistence enabled (dump.rdb file)
- **Jobs survive worker crashes** and server restarts
- **Delayed jobs remain scheduled** even when worker is offline
- **Database tracks job state** independently for audit trail
- **On restart**, worker reconnects to Redis and resumes processing queued jobs

### Idempotency Enforcement

1. Before sending, worker checks `EmailLog` table for existing record with same `jobId`
2. If found, skip send and mark job complete (prevents duplicates on retry)
3. If not found, send email and insert log record in same transaction
4. Database unique constraint on `EmailLog.jobId` provides safety net
5. BullMQ job ID matches database job ID for correlation

### Concurrency & Rate Limiting

**Concurrency**:
- Worker processes 5 emails concurrently (configurable via `CONCURRENCY` constant)
- BullMQ limiter enforces minimum 100ms delay between job starts
- Prevents overwhelming SMTP server

**Rate Limiting**:
- **Per-sender** hourly limits (not global)
- Redis key structure: `rate_limit:{senderEmail}:{hourTimestamp}`
- Counter incremented after each successful send
- Keys expire after 2 hours (TTL) to prevent memory bloat
- When limit exceeded:
  - Calculate delay to next hour window
  - Move job to delayed state using `job.moveToDelayed()`
  - Job automatically retries in next hour
  - No manual intervention required

### Failure Scenarios

| Scenario | Behavior | Recovery |
|----------|----------|----------|
| **Redis goes down** | Worker stops, API returns 500 | Jobs persist in dump.rdb, resume when Redis restarts |
| **Worker crashes mid-send** | Job remains in queue | Retries on worker restart, idempotency prevents duplicate |
| **Database unavailable** | Jobs fail and retry (up to 3 attempts) | Resumes when database recovers |
| **Hourly limit exceeded** | Job rescheduled to next hour | Automatic, no data loss |
| **SMTP failure** | Job retries with exponential backoff | Up to 3 attempts, then marked failed |

## 🛠️ Setup Instructions

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Redis 6+
- Google OAuth credentials ([Get them here](https://console.cloud.google.com/apis/credentials))

### 1. Clone and Install

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Configure Environment Variables

**Backend** (`backend/.env`):
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/emailscheduler"
REDIS_HOST="localhost"
REDIS_PORT="6379"

# Get from Google Cloud Console
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
GOOGLE_CALLBACK_URL="http://localhost:4000/api/auth/google/callback"

SESSION_SECRET="your-random-secret-change-in-production"
FRONTEND_URL="http://localhost:3000"
PORT="4000"

# Optional: Production SMTP (defaults to Ethereal for testing)
# SMTP_HOST="smtp.gmail.com"
# SMTP_PORT="587"
# SMTP_USER="your-email@gmail.com"
# SMTP_PASS="your-app-password"
```

**Frontend** (`frontend/.env.local`):
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

### 3. Setup Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable Google+ API
4. Create OAuth 2.0 credentials:
   - Application type: Web application
   - Authorized redirect URIs: `http://localhost:4000/api/auth/google/callback`
5. Copy Client ID and Client Secret to backend `.env`

### 4. Setup Database

```bash
cd backend

# Run migrations
npx prisma migrate dev --name init

# Generate Prisma client
npx prisma generate
```

### 5. Start Services

**Option A: Manual (3 terminals)**

```bash
# Terminal 1: Start Redis
redis-server

# Terminal 2: Start PostgreSQL (if not running as service)
# On Windows with PostgreSQL installed:
# It usually runs as a service automatically

# Terminal 3: Start backend worker
cd backend
npm run worker

# Terminal 4: Start backend API
cd backend
npm run dev

# Terminal 5: Start frontend
cd frontend
npm run dev
```

**Option B: Docker Compose (recommended)**

Create `docker-compose.yml` in project root:

```yaml
version: '3.8'
services:
  postgres:
    image: postgres:14
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: emailscheduler
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:6
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

volumes:
  postgres_data:
  redis_data:
```

Then:
```bash
# Start services
docker-compose up -d

# Run backend
cd backend
npm run worker &  # Start worker in background
npm run dev       # Start API

# Run frontend
cd frontend
npm run dev
```

### 6. Access Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:4000
- **Ethereal Email Preview**: Check worker console logs for preview URLs

## 📖 Usage

### 1. Login

1. Navigate to http://localhost:3000
2. Click "Sign in with Google"
3. Authorize the application
4. Redirected to dashboard

### 2. Schedule Email Campaign

1. Fill in the compose form:
   - **Subject**: Email subject line
   - **Body**: Email content (HTML supported)
   - **Sender Email**: From address
   - **Recipients CSV**: Upload CSV with `email` column
   - **Start Time**: When to begin sending
   - **Delay**: Seconds between each email
   - **Hourly Limit**: Max emails per hour from this sender
2. Click "Schedule Campaign"
3. View progress in "Scheduled Emails" tab

### 3. Monitor Emails

- **Scheduled Emails**: Shows campaigns in progress with real-time progress bars
- **Sent Emails**: Shows individual sent emails with success/failure status
- **Preview Links**: Click "Preview" to view email in Ethereal (test mode)

### 4. CSV Format

Create a CSV file with email addresses:

```csv
email
john@example.com
jane@example.com
bob@example.com
```

## 🧪 Testing

### Test Rate Limiting

```bash
# Schedule campaign with low hourly limit
# Subject: "Test Rate Limiting"
# Recipients: 10 emails
# Hourly Limit: 3
# Delay: 5 seconds

# Expected behavior:
# - First 3 emails sent immediately
# - Remaining 7 rescheduled to next hour
# - Check Redis: redis-cli GET "rate_limit:sender@example.com:<timestamp>"
```

### Test Restart Persistence

```bash
# 1. Schedule campaign with 20 emails
# 2. Wait for 5 emails to send
# 3. Stop worker (Ctrl+C)
# 4. Restart worker: npm run worker
# 5. Verify remaining 15 emails send
# 6. Check database: no duplicate logs
```

### Test Idempotency

```bash
# 1. Schedule campaign
# 2. While sending, manually retry a job in BullMQ
# 3. Check logs: should see "already sent, skipping"
# 4. Verify no duplicate in EmailLog table
```

## 🔧 Configuration

### Worker Settings

Edit `backend/src/workers/emailWorker.ts`:

```typescript
const CONCURRENCY = 5;        // Concurrent email sends
const MIN_DELAY_MS = 100;     // Minimum delay between jobs
```

### Queue Settings

Edit `backend/src/queues/emailQueue.ts`:

```typescript
defaultJobOptions: {
  attempts: 3,                // Retry failed jobs 3 times
  backoff: {
    type: 'exponential',
    delay: 2000,              // Start with 2s, then 4s, then 8s
  },
}
```

## 🚨 Trade-offs & Assumptions

### Trade-offs

1. **Per-sender vs Global Rate Limiting**
   - ✅ Chosen: Per-sender (more fair, prevents one user blocking others)
   - ❌ Alternative: Global (simpler, but less flexible)

2. **Database vs Redis for Idempotency**
   - ✅ Chosen: Database (durable, source of truth)
   - ❌ Alternative: Redis (faster, but less durable)

3. **Rescheduling vs Failing on Rate Limit**
   - ✅ Chosen: Automatic rescheduling (better UX, no manual intervention)
   - ❌ Alternative: Fail and require manual retry (simpler code, worse UX)

### Assumptions

1. **Email delays acceptable**: Emails can be delayed by hours if rate limit exceeded (acceptable for bulk campaigns)
2. **Ethereal sufficient for testing**: Production requires real SMTP configuration
3. **Single worker instance**: Production should use multiple workers with Redis-based locking
4. **CSV format**: Assumes CSV has `email` column (case-insensitive)

## 📊 Database Schema

```prisma
model User {
  id        String   @id @default(uuid())
  email     String   @unique
  name      String?
  googleId  String   @unique
  campaigns EmailCampaign[]
}

model EmailCampaign {
  id           String   @id @default(uuid())
  userId       String
  subject      String
  body         String
  senderEmail  String
  startTime    DateTime
  delaySeconds Int
  hourlyLimit  Int
  status       String   // 'pending', 'processing', 'completed'
  totalJobs    Int
  sentJobs     Int
  failedJobs   Int
  jobs         EmailJob[]
}

model EmailJob {
  id             String   @id @default(uuid())
  campaignId     String
  recipientEmail String
  scheduledAt    DateTime
  status         String   // 'pending', 'sent', 'failed', 'rescheduled'
  bullJobId      String?  @unique
  log            EmailLog?
}

model EmailLog {
  id         String   @id @default(uuid())
  jobId      String   @unique  // Ensures idempotency
  sentAt     DateTime
  success    Boolean
  error      String?
  messageId  String?
  previewUrl String?
}
```

## 🐛 Troubleshooting

### "Unauthorized" error on dashboard

- Check if Google OAuth credentials are correct
- Verify callback URL matches Google Cloud Console
- Clear browser cookies and try again

### Emails not sending

- Check worker is running: `npm run worker`
- Check Redis is running: `redis-cli ping` (should return PONG)
- Check worker logs for errors
- Verify Ethereal SMTP is accessible (or configure production SMTP)

### Rate limiting not working

- Check Redis connection in worker logs
- Verify Redis keys: `redis-cli KEYS "rate_limit:*"`
- Check hourly limit value in campaign

### Jobs not persisting after restart

- Verify Redis persistence is enabled: `redis-cli CONFIG GET save`
- Check for `dump.rdb` file in Redis directory
- Ensure Redis has write permissions

## 📝 API Endpoints

### Authentication

```
GET  /api/auth/google          - Initiate Google OAuth
GET  /api/auth/google/callback - OAuth callback
GET  /api/auth/me              - Get current user
POST /api/auth/logout          - Logout
```

### Campaigns

```
POST /api/campaigns/schedule   - Schedule new campaign
GET  /api/campaigns/scheduled  - Get scheduled campaigns
GET  /api/campaigns/sent       - Get sent emails
GET  /api/campaigns/:id        - Get campaign details
```

## 🎯 Production Checklist

- [ ] Configure production SMTP (Gmail, SendGrid, etc.)
- [ ] Set strong `SESSION_SECRET`
- [ ] Enable Redis persistence (`appendonly yes` in redis.conf)
- [ ] Set up Redis Sentinel or Cluster for HA
- [ ] Use PostgreSQL connection pooling
- [ ] Deploy multiple worker instances with distributed locking
- [ ] Add monitoring (Prometheus, Grafana)
- [ ] Set up error tracking (Sentry)
- [ ] Configure rate limiting per user (not just per sender)
- [ ] Add email template system
- [ ] Implement webhook notifications for campaign completion
- [ ] Add retry queue for failed emails
- [ ] Set up backup and disaster recovery

## 📄 License

MIT

Built with ❤️ using TypeScript and modern web technologies.
