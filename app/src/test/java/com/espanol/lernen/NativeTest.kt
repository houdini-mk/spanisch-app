package com.espanol.lernen

import com.espanol.lernen.notify.ReminderRules
import com.espanol.lernen.sync.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class NativeTest {

    // ---- Vergleich vor dem Schreiben

    @Test fun canonicalIgnoresOrderAndNumberType() {
        val fromFirestore = mapOf("b" to listOf(1L, 2.5), "a" to mapOf("t" to 1.7e12, "s" to null))
        val fromJson = mapOf("a" to mapOf("s" to null, "t" to 1_700_000_000_000L), "b" to listOf(1, 2.5))
        assertEquals(Json.canonical(fromFirestore), Json.canonical(fromJson))
        assertFalse(Json.canonical(mapOf("a" to 1)) == Json.canonical(mapOf("a" to "1")))
        assertFalse(Json.canonical(null) == Json.canonical(emptyMap<String, Any>()))
    }

    // ---- Erinnerung

    private val today = LocalDate.of(2026, 12, 10)
    private val on = ReminderRules.Settings(enabled = true, lastLearned = "2026-12-09", topic = "por und para", due = 3)

    @Test fun remindsWhenNotYetLearned() = assertTrue(ReminderRules.shouldNotify(on, today, "2026-12-01", ""))

    @Test fun silentWhenOffLearnedOrAlreadyReminded() {
        assertFalse(ReminderRules.shouldNotify(on.copy(enabled = false), today, "", ""))
        assertFalse(ReminderRules.shouldNotify(on.copy(learnedToday = "2026-12-10"), today, "", ""))
        assertFalse(ReminderRules.shouldNotify(on.copy(lastLearned = "2026-12-10"), today, "", ""))
        assertFalse(ReminderRules.shouldNotify(on, today, "2026-12-01", "2026-12-10"))
    }

    @Test fun pausesAfterSevenIdleDays() {
        assertTrue(ReminderRules.shouldNotify(on.copy(lastLearned = "2026-12-03"), today, "2026-11-01", ""))
        assertFalse(ReminderRules.shouldNotify(on.copy(lastLearned = "2026-12-02"), today, "2026-11-01", ""))
        // frisch eingeschaltet: wieder erinnern, auch wenn lange nichts gelernt wurde
        assertTrue(ReminderRules.shouldNotify(on.copy(lastLearned = "2026-11-01"), today, "2026-12-09", ""))
    }

    @Test fun nextTriggerIsTodayOrTomorrow() {
        val noon = LocalDateTime.of(2026, 12, 10, 12, 0)
        assertEquals(LocalDateTime.of(2026, 12, 10, 19, 0), ReminderRules.nextTrigger(noon, "19:00"))
        assertEquals(LocalDateTime.of(2026, 12, 11, 8, 30), ReminderRules.nextTrigger(noon, "08:30"))
        assertEquals(LocalDateTime.of(2026, 12, 11, 12, 0), ReminderRules.nextTrigger(noon, "12:00"))
    }

    @Test fun textsRotateDaily() {
        val titles = (0L..11L).map { ReminderRules.text(on, today.plusDays(it)).first }
        assertEquals(12, titles.toSet().size)
        assertTrue(ReminderRules.text(on, today).second.startsWith("3 Wörter sind fällig."))
    }
}
