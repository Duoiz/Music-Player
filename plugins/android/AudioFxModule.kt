package com.music.player

import android.media.audiofx.BassBoost
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.Equalizer
import android.os.Build
import android.util.Log
import androidx.annotation.RequiresApi
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Sound shaping for the player's audio session.
 *
 * Android 9+ uses DynamicsProcessing: our own band layout plus a limiter, so
 * large boosts stay loud without clipping. Older devices (or ones that reject
 * it) fall back to the built-in Equalizer. "Punch" adds BassBoost on top.
 *
 * JS side: src/services/audioFx.ts
 */
class AudioFxModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private var sessionId = 0
    private var dynamics: DynamicsProcessing? = null
    private var equalizer: Equalizer? = null
    private var bassBoost: BassBoost? = null

    override fun getName(): String = "AudioFx"

    @ReactMethod
    fun apply(
        session: Int,
        enabled: Boolean,
        frequencies: ReadableArray,
        gains: ReadableArray,
        punch: Double,
        promise: Promise
    ) {
        synchronized(this) {
            try {
                if (session <= 0) {
                    promise.resolve("waiting")
                    return
                }
                if (session != sessionId) releaseEffects()
                sessionId = session

                if (!enabled) {
                    releaseEffects()
                    promise.resolve("off")
                    return
                }

                val count = minOf(frequencies.size(), gains.size())
                val freqs = FloatArray(count) { frequencies.getDouble(it).toFloat() }
                val levels = FloatArray(count) { gains.getDouble(it).toFloat() }

                var engine: String? = null
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    try {
                        applyDynamics(session, freqs, levels)
                        engine = "dynamics"
                    } catch (e: Exception) {
                        Log.w(TAG, "DynamicsProcessing unavailable: ${e.message}")
                        dynamics?.release()
                        dynamics = null
                    }
                }
                if (engine == null) {
                    applyEqualizer(session, freqs, levels)
                    engine = "equalizer"
                }
                applyPunch(session, punch)
                promise.resolve(engine)
            } catch (e: Exception) {
                Log.e(TAG, "apply failed: ${e.message}", e)
                releaseEffects()
                promise.reject("AUDIO_FX", e.message, e)
            }
        }
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private fun applyDynamics(session: Int, freqs: FloatArray, gains: FloatArray) {
        val count = freqs.size
        val eq = DynamicsProcessing.Eq(true, true, count)
        for (i in 0 until count) {
            // each band is described by its upper edge: halfway (logarithmically) to the next centre
            val cutoff = if (i < count - 1) sqrt(freqs[i] * freqs[i + 1]) else 20000f
            eq.setBand(i, DynamicsProcessing.EqBand(true, cutoff, gains[i]))
        }
        // leave a little headroom for boosts and let the limiter catch the peaks
        val headroom = -0.3f * max(0f, gains.maxOrNull() ?: 0f)

        val processor = dynamics ?: createDynamics(session, count, eq)
        processor.setPreEqAllChannelsTo(eq)
        processor.setInputGainAllChannelsTo(headroom)
        processor.enabled = true
    }

    @RequiresApi(Build.VERSION_CODES.P)
    private fun createDynamics(session: Int, bandCount: Int, eq: DynamicsProcessing.Eq): DynamicsProcessing {
        val limiter = DynamicsProcessing.Limiter(true, true, 0, 1f, 60f, 10f, -1.5f, 0f)
        val config = DynamicsProcessing.Config.Builder(
            DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
            2, // channels
            true, bandCount, // pre EQ
            false, 0, // multi-band compressor
            false, 0, // post EQ
            true // limiter
        )
            .setPreEqAllChannelsTo(eq)
            .setLimiterAllChannelsTo(limiter)
            .build()
        return DynamicsProcessing(0, session, config).also { dynamics = it }
    }

    private fun applyEqualizer(session: Int, freqs: FloatArray, gains: FloatArray) {
        val eq = equalizer ?: Equalizer(0, session).also { equalizer = it }
        val range = eq.bandLevelRange
        for (band in 0 until eq.numberOfBands) {
            val centre = eq.getCenterFreq(band.toShort()) / 1000f // milliHz to Hz
            val millibels = (interpolate(freqs, gains, centre) * 100).toInt()
                .coerceIn(range[0].toInt(), range[1].toInt())
            eq.setBandLevel(band.toShort(), millibels.toShort())
        }
        eq.enabled = true
    }

    /** Gain at a frequency, interpolated on a logarithmic axis. */
    private fun interpolate(freqs: FloatArray, gains: FloatArray, frequency: Float): Float {
        if (freqs.isEmpty()) return 0f
        if (frequency <= freqs.first()) return gains.first()
        for (i in 1 until freqs.size) {
            if (frequency <= freqs[i]) {
                val t = ln(frequency / freqs[i - 1]) / ln(freqs[i] / freqs[i - 1])
                return gains[i - 1] + (gains[i] - gains[i - 1]) * t
            }
        }
        return gains.last()
    }

    private fun applyPunch(session: Int, punch: Double) {
        try {
            if (punch <= 0.0) {
                bassBoost?.release()
                bassBoost = null
                return
            }
            val boost = bassBoost ?: BassBoost(0, session).also { bassBoost = it }
            if (boost.strengthSupported) {
                boost.setStrength((punch.coerceIn(0.0, 1.0) * 1000).toInt().toShort())
            }
            boost.enabled = true
        } catch (e: Exception) {
            // not every device has a bass boost effect; the equalizer still works without it
            Log.w(TAG, "BassBoost unavailable: ${e.message}")
        }
    }

    private fun releaseEffects() {
        listOfNotNull(dynamics, equalizer, bassBoost).forEach {
            try {
                it.release()
            } catch (e: Exception) {
                Log.w(TAG, "release failed: ${e.message}")
            }
        }
        dynamics = null
        equalizer = null
        bassBoost = null
    }

    override fun invalidate() {
        synchronized(this) { releaseEffects() }
        super.invalidate()
    }

    private companion object {
        const val TAG = "AudioFx"
    }
}
