package com.music.player

import android.content.ContentUris
import android.content.pm.PackageManager
import android.database.Cursor
import android.media.MediaScannerConnection
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.io.File
import java.security.MessageDigest

class MediaScannerModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private val context = reactContext
    private val scope = CoroutineScope(Dispatchers.IO)

    override fun getName(): String = "MediaScannerModule"

    @ReactMethod
    fun checkPermissions(promise: Promise) {
        try {
            val hasPermission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ContextCompat.checkSelfPermission(
                    context,
                    android.Manifest.permission.READ_MEDIA_AUDIO
                ) == PackageManager.PERMISSION_GRANTED
            } else {
                ContextCompat.checkSelfPermission(
                    context,
                    android.Manifest.permission.READ_EXTERNAL_STORAGE
                ) == PackageManager.PERMISSION_GRANTED
            }
            promise.resolve(hasPermission)
        } catch (e: Exception) {
            promise.reject("PERMISSION_CHECK_ERROR", e.message)
        }
    }

    private fun hasAudioPermission(): Boolean {
        val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            android.Manifest.permission.READ_MEDIA_AUDIO
        } else {
            android.Manifest.permission.READ_EXTERNAL_STORAGE
        }
        return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
    }

    @ReactMethod
    fun scanAudioFiles(promise: Promise) {
        scope.launch {
            if (!hasAudioPermission()) {
                promise.reject("PERMISSION_DENIED", "Audio permission denied")
                return@launch
            }
            try {
                val results = Arguments.createArray()
                val seenPaths = HashSet<String>()

                // 1. Query Android MediaStore
                val projection = mutableListOf(
                    MediaStore.Audio.Media._ID,
                    MediaStore.Audio.Media.TITLE,
                    MediaStore.Audio.Media.ARTIST,
                    MediaStore.Audio.Media.ALBUM,
                    MediaStore.Audio.Media.DURATION,
                    MediaStore.Audio.Media.DATA,
                    MediaStore.Audio.Media.ALBUM_ID,
                    MediaStore.Audio.Media.SIZE
                )
                // the genre column only exists from Android 11
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    projection.add(MediaStore.Audio.Media.GENRE)
                }

                // anything marked as music, or with an audio file ending, but never alert sounds
                val extensionMatch = SUPPORTED_EXTENSIONS.joinToString(" OR ") {
                    "${MediaStore.Audio.Media.DATA} LIKE '%.$it'"
                }
                val selection = "(${MediaStore.Audio.Media.IS_MUSIC} != 0 OR $extensionMatch) AND " +
                        "${MediaStore.Audio.Media.IS_RINGTONE} = 0 AND " +
                        "${MediaStore.Audio.Media.IS_NOTIFICATION} = 0 AND " +
                        "${MediaStore.Audio.Media.IS_ALARM} = 0"

                val sortOrder = "${MediaStore.Audio.Media.TITLE} ASC"

                val contentResolver = context.contentResolver
                var cursor: Cursor? = null
                var queryError: Exception? = null

                try {
                    cursor = contentResolver.query(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        projection.toTypedArray(),
                        selection,
                        null,
                        sortOrder
                    )

                    cursor?.let {
                        val idColumn = it.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                        val titleColumn = it.getColumnIndex(MediaStore.Audio.Media.TITLE)
                        val artistColumn = it.getColumnIndex(MediaStore.Audio.Media.ARTIST)
                        val albumColumn = it.getColumnIndex(MediaStore.Audio.Media.ALBUM)
                        val durationColumn = it.getColumnIndex(MediaStore.Audio.Media.DURATION)
                        val dataColumn = it.getColumnIndex(MediaStore.Audio.Media.DATA)
                        val albumIdColumn = it.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID)
                        val sizeColumn = it.getColumnIndex(MediaStore.Audio.Media.SIZE)
                        val genreColumn = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            it.getColumnIndex(MediaStore.Audio.Media.GENRE)
                        } else {
                            -1
                        }

                        while (it.moveToNext()) {
                            val id = it.getLong(idColumn)
                            val dataPath = if (dataColumn != -1) it.getString(dataColumn) ?: "" else ""
                            val size = if (sizeColumn != -1) it.getLong(sizeColumn) else 0L

                            // skip empty and broken files (alert sounds are excluded by the query)
                            if (size in 1..MIN_BYTES) continue

                            val rawTitle = if (titleColumn != -1) it.getString(titleColumn) else null
                            val rawArtist = if (artistColumn != -1) it.getString(artistColumn) else null
                            val rawAlbum = if (albumColumn != -1) it.getString(albumColumn) else null
                            val durationMs = if (durationColumn != -1) it.getLong(durationColumn) else 0L

                            val title = if (!rawTitle.isNullOrBlank()) rawTitle else {
                                if (dataPath.isNotBlank()) File(dataPath).nameWithoutExtension else "Track $id"
                            }

                            val artist = if (!rawArtist.isNullOrBlank() && rawArtist != "<unknown>") rawArtist else "Unknown Artist"
                            val album = if (!rawAlbum.isNullOrBlank() && rawAlbum != "<unknown>") rawAlbum else "Unknown Album"
                            val durationSec = if (durationMs > 0) Math.round(durationMs / 1000.0).toInt() else 0

                            val contentUri = ContentUris.withAppendedId(
                                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                                id
                            ).toString()

                            val albumId = if (albumIdColumn != -1) it.getLong(albumIdColumn) else -1L
                            val artworkUri = if (albumId > 0) {
                                ContentUris.withAppendedId(
                                    Uri.parse("content://media/external/audio/albumart"),
                                    albumId
                                ).toString()
                            } else {
                                ""
                            }

                            val playableUrl = if (dataPath.isNotBlank() && File(dataPath).exists()) {
                                Uri.fromFile(File(dataPath)).toString()
                            } else {
                                contentUri
                            }

                            if (dataPath.isNotBlank()) {
                                seenPaths.add(dataPath.lowercase())
                            }

                            val trackMap = Arguments.createMap().apply {
                                putString("id", "local_$id")
                                putString("title", title)
                                putString("artist", artist)
                                putString("album", album)
                                putInt("duration", durationSec)
                                putString("url", playableUrl)
                                putString("contentUri", contentUri)
                                putString("filePath", dataPath)
                                putString("artwork", artworkUri)
                                putString("genre", if (genreColumn != -1) it.getString(genreColumn) ?: "" else "")
                                putString("folder", File(dataPath).parentFile?.name ?: "")
                                putDouble("size", size.toDouble())
                                putBoolean("isLocal", true)
                            }

                            results.pushMap(trackMap)
                        }
                    }
                } catch (e: Exception) {
                    queryError = e
                    Log.e("MediaScanner", "Error querying MediaStore: ${e.message}", e)
                } finally {
                    cursor?.close()
                }

                // 2. Direct folder fallback for unindexed files in Music & Download folders
                scanCommonDirectories(results, seenPaths)

                // report a failed query instead of pretending the phone has no music
                val failure = queryError
                if (failure != null && results.size() == 0) {
                    promise.reject("SCAN_ERROR", "MediaStore query failed: ${failure.message}", failure)
                    return@launch
                }

                Log.i("MediaScanner", "Scanned ${results.size()} local audio files")
                promise.resolve(results)
            } catch (e: Exception) {
                Log.e("MediaScanner", "scanAudioFiles error: ${e.message}", e)
                promise.reject("SCAN_ERROR", e.message)
            }
        }
    }

    private fun scanCommonDirectories(results: WritableArray, seenPaths: HashSet<String>) {
        val candidateDirs = listOf(
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC),
            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        )
        val unindexed = mutableListOf<String>()

        for (dir in candidateDirs) {
            if (dir.exists() && dir.isDirectory) {
                scanDirRecursive(dir, results, seenPaths, unindexed, 0)
            }
        }

        // ask Android to index what it missed, so it appears with full details next time
        if (unindexed.isNotEmpty()) {
            MediaScannerConnection.scanFile(context, unindexed.toTypedArray(), null, null)
        }
    }

    private fun scanDirRecursive(
        dir: File,
        results: WritableArray,
        seenPaths: HashSet<String>,
        unindexed: MutableList<String>,
        depth: Int
    ) {
        if (depth > MAX_DEPTH) return // Avoid deeply nested folders
        val files = dir.listFiles() ?: return

        for (file in files) {
            if (file.isDirectory && !file.name.startsWith(".")) {
                scanDirRecursive(file, results, seenPaths, unindexed, depth + 1)
            } else if (file.isFile) {
                val ext = file.extension.lowercase()
                val path = file.absolutePath.lowercase()

                if (SUPPORTED_EXTENSIONS.contains(ext) && !seenPaths.contains(path)) {
                    if (file.length() <= MIN_BYTES) continue

                    seenPaths.add(path)
                    unindexed.add(file.absolutePath)
                    results.pushMap(describeFile(file))
                }
            }
        }
    }

    /** Reads the tags of a file Android hasn't indexed. Missing tags fall back to the file name. */
    private fun describeFile(file: File): WritableMap {
        var title: String? = null
        var artist: String? = null
        var album: String? = null
        var genre: String? = null
        var durationSec = 0

        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(file.absolutePath)
            title = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
            artist = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST)
            album = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM)
            genre = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_GENRE)
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()?.let {
                durationSec = Math.round(it / 1000.0).toInt()
            }
        } catch (e: Exception) {
            Log.w("MediaScanner", "No tags for ${file.name}: ${e.message}")
        } finally {
            retriever.release()
        }

        return Arguments.createMap().apply {
            // the full path keeps ids apart when two folders hold files with one name
            putString("id", "local_file_${stableHash(file.absolutePath)}")
            putString("title", title?.takeIf { it.isNotBlank() } ?: file.nameWithoutExtension)
            putString("artist", artist?.takeIf { it.isNotBlank() } ?: "Unknown Artist")
            putString("album", album?.takeIf { it.isNotBlank() } ?: "Unknown Album")
            putString("genre", genre ?: "")
            putString("folder", file.parentFile?.name ?: "")
            putInt("duration", durationSec)
            putString("url", Uri.fromFile(file).toString())
            putString("contentUri", "")
            putString("filePath", file.absolutePath)
            putString("artwork", "")
            putDouble("size", file.length().toDouble())
            putBoolean("isLocal", true)
        }
    }

    private fun stableHash(text: String): String =
        MessageDigest.getInstance("SHA-1")
            .digest(text.toByteArray())
            .take(8)
            .joinToString("") { "%02x".format(it) }

    private companion object {
        val SUPPORTED_EXTENSIONS = listOf("mp3", "m4a", "aac", "flac", "wav", "ogg", "opus")
        const val MIN_BYTES = 10_240L
        const val MAX_DEPTH = 6
    }
}
