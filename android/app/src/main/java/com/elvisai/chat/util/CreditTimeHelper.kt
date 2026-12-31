package com.elvisai.chat.util

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

object CreditTimeHelper {
    const val FREE_DAILY_LIMIT = 4
    const val PRO_DAILY_LIMIT = 50
    val TANZANIA_ZONE: ZoneId = ZoneId.of("Africa/Dar_es_Salaam")

    private val dateKeyFormatter: DateTimeFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.US)

    fun currentDateKey(nowMs: Long = System.currentTimeMillis()): String =
        Instant.ofEpochMilli(nowMs).atZone(TANZANIA_ZONE).toLocalDate().format(dateKeyFormatter)

    fun nextTanzaniaMidnightMs(nowMs: Long = System.currentTimeMillis()): Long =
        Instant.ofEpochMilli(nowMs)
            .atZone(TANZANIA_ZONE)
            .toLocalDate()
            .plusDays(1)
            .atStartOfDay(TANZANIA_ZONE)
            .toInstant()
            .toEpochMilli()

    fun formatCountdown(remainingMs: Long): String {
        val clampedSec = (remainingMs / 1000L).coerceAtLeast(0L)
        val hours = clampedSec / 3600L
        val minutes = (clampedSec % 3600L) / 60L
        val seconds = clampedSec % 60L
        return String.format(Locale.US, "%02dh %02dm %02ds", hours, minutes, seconds)
    }

    fun formatRelativeTime(timestampMs: Long): String {
        val diffSec = ((System.currentTimeMillis() - timestampMs) / 1000L).coerceAtLeast(0L)
        return when {
            diffSec < 60L -> "Just now"
            diffSec < 3600L -> "${diffSec / 60L}m ago"
            diffSec < 86_400L -> "${diffSec / 3600L}h ago"
            diffSec < 172_800L -> "Yesterday"
            else -> Instant.ofEpochMilli(timestampMs)
                .atZone(TANZANIA_ZONE)
                .format(DateTimeFormatter.ofPattern("MMM d", Locale.US))
        }
    }
}
