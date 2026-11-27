const path = require('path')
require('dotenv').config({ path: path.resolve(__dirname, '../.env') })
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') })

const { execFile } = require('child_process')
const { promisify } = require('util')
const { isValidVideoId, redactSecrets } = require('./safety')
const execFileAsync = promisify(execFile)

const OPTIONS = { timeout: 30000, maxBuffer: 20 * 1024 * 1024 }

function getProxyArgs() {
	const proxyUrl = process.env.WEBSHARE_PROXY_URL || process.env.PROXY_URL
	const args = ['--extractor-args', 'youtube:player_client=android']
	return proxyUrl ? ['--proxy', proxyUrl, ...args] : args
}

/**
 * Runs yt-dlp without a shell, so nothing in a request can be run as a command.
 */
async function ytdlp(...args) {
	const { stdout } = await execFileAsync(
		'python',
		['-m', 'yt_dlp', ...getProxyArgs(), '--no-playlist', '--no-warnings', ...args],
		OPTIONS
	)
	return stdout
}

/**
 * Extract the direct audio stream URL from a YouTube video using yt-dlp.
 *
 * @param {string} videoId - YouTube video ID (e.g., "dQw4w9WgXcQ")
 * @returns {Promise<Object>} Stream info with URL and metadata
 */
async function extractStreamUrl(videoId) {
	if (!isValidVideoId(videoId)) {
		throw new Error('Invalid video id')
	}
	const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`
	// -f bestaudio: audio only; --get-url: print the direct address
	const getUrl = async () => (await ytdlp('-f', 'm4a/bestaudio/best', '--get-url', youtubeUrl)).trim()

	try {
		const streamUrl = await getUrl()

		// Also extract metadata (title, artist, thumbnail, duration)
		const metadata = JSON.parse(await ytdlp('--dump-json', youtubeUrl))

		return {
			streamUrl,
			metadata: {
				title: metadata.title || 'Unknown',
				artist: metadata.artist || metadata.uploader || metadata.channel || 'Unknown Artist',
				thumbnail:
					metadata.thumbnail ||
					metadata.thumbnails?.[metadata.thumbnails.length - 1]?.url ||
					'',
				duration: metadata.duration || 0,
			},
		}
	} catch (error) {
		// If metadata extraction fails, try to get at least the stream URL
		try {
			return {
				streamUrl: await getUrl(),
				metadata: {
					title: 'Unknown',
					artist: 'Unknown Artist',
					thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
					duration: 0,
				},
			}
		} catch (fallbackError) {
			// the failed command contains the proxy login, so it must be scrubbed
			throw new Error(`yt-dlp extraction failed: ${redactSecrets(error.message)}`)
		}
	}
}

module.exports = { extractStreamUrl }
