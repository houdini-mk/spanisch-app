package com.espanol.lernen.notify

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.temporal.ChronoUnit

/** Wann erinnert wird und mit welchem Text. Ohne Android-Abhängigkeiten, damit testbar. */
object ReminderRules {

    const val PAUSE_AFTER_DAYS = 7L

    data class Settings(
        val enabled: Boolean = false,
        val time: String = "19:00",
        /** Datum (JJJJ-MM-TT), wenn heute schon gelernt wurde, sonst leer. */
        val learnedToday: String = "",
        val lastLearned: String = "",
        val due: Int = 0,
        val topic: String = "",
        val minutes: Int = 15,
    )

    private fun date(s: String): LocalDate? = runCatching { LocalDate.parse(s) }.getOrNull()

    /** Höchstens eine Meldung am Tag, nicht nach dem Lernen, nach 7 Tagen Pause Ruhe. */
    fun shouldNotify(s: Settings, today: LocalDate, enabledSince: String, lastNotified: String): Boolean {
        if (!s.enabled) return false
        val day = today.toString()
        if (s.learnedToday == day || s.lastLearned == day || lastNotified == day) return false
        // Maßgeblich ist das spätere Datum: letzter Lerntag oder Einschalten der Erinnerung
        val since = listOfNotNull(date(s.lastLearned), date(enabledSince)).maxOrNull() ?: today
        return ChronoUnit.DAYS.between(since, today) <= PAUSE_AFTER_DAYS
    }

    fun nextTrigger(now: LocalDateTime, time: String): LocalDateTime {
        val t = runCatching { LocalTime.parse(time) }.getOrDefault(LocalTime.of(19, 0))
        val today = now.toLocalDate().atTime(t)
        return if (today.isAfter(now)) today else today.plusDays(1)
    }

    fun text(s: Settings, today: LocalDate): Pair<String, String> {
        val due = if (s.due == 1) "1 Wort ist fällig" else "${s.due} Wörter sind fällig"
        val texts = listOf(
            "¡Hola!" to "${s.minutes} Minuten Spanisch? Heute geht es um „${s.topic}“.",
            "¿Seguimos?" to "Ein Artikel von heute wartet auf dich.",
            "Zeit für Spanisch" to "Der Schwerpunkt heute: „${s.topic}“.",
            "Una frase al día" to "Auch fünf Minuten zählen.",
            "¿Cómo era?" to "Hol dir die Wörter von gestern zurück.",
            "Was gibt es Neues?" to "Lies kurz nach, was in Madrid und Buenos Aires Thema ist.",
            "Poco a poco" to "Kleine Schritte halten dein Niveau.",
            "¿Ser o estar?" to "Kurz üben, dann sitzt es.",
            "Pausa corta" to "Nutze sie für „${s.topic}“.",
            "Hoy toca español" to "Deine Einheit dauert etwa ${s.minutes} Minuten.",
            "Jaque al subjuntivo" to "Ein paar Aufgaben, und du bist wieder drin.",
            "Tu español te espera" to "Wiederhole jetzt, bevor du es vergisst.",
        )
        val (title, body) = texts[Math.floorMod(today.toEpochDay(), texts.size.toLong()).toInt()]
        return title to if (s.due > 0) "$due. $body" else body
    }
}
