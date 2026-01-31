import redisConnection from '../config/redis';

/**
 * Get Redis key for rate limiting based on sender email and current hour
 * Format: rate_limit:{senderEmail}:{hourTimestamp}
 */
function getHourKey(senderEmail: string): string {
    const now = new Date();
    const hourTimestamp = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        now.getHours()
    ).getTime();
    return `rate_limit:${senderEmail}:${hourTimestamp}`;
}

/**
 * Check if sender can send another email within their hourly limit
 */
export async function checkRateLimit(
    senderEmail: string,
    hourlyLimit: number
): Promise<boolean> {
    const key = getHourKey(senderEmail);
    const current = await redisConnection.get(key);
    const count = current ? parseInt(current) : 0;
    return count < hourlyLimit;
}

/**
 * Increment the rate limit counter for a sender
 * Sets 2-hour expiry on first increment to prevent memory bloat
 */
export async function incrementRateLimit(senderEmail: string): Promise<number> {
    const key = getHourKey(senderEmail);
    const current = await redisConnection.incr(key);

    // Set expiry on first increment (2 hours)
    if (current === 1) {
        await redisConnection.expire(key, 7200);
    }

    return current;
}

/**
 * Get current rate limit count for a sender
 */
export async function getCurrentCount(senderEmail: string): Promise<number> {
    const key = getHourKey(senderEmail);
    const current = await redisConnection.get(key);
    return current ? parseInt(current) : 0;
}

/**
 * Calculate delay until next hour window (in milliseconds)
 */
export function getDelayToNextHour(): number {
    const now = new Date();
    const nextHour = new Date(now);
    nextHour.setHours(now.getHours() + 1, 1, 0, 0); // Next hour + 1 minute buffer
    return nextHour.getTime() - now.getTime();
}
