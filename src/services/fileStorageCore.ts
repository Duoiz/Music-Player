/**
 * Saves each store as its own file. AsyncStorage on Android cannot read back
 * rows over about 2 MB, so a large library silently disappeared on restart.
 * The file system and the old storage are passed in, which keeps this testable.
 */

export interface FileOps {
	/** resolves null when the file doesn't exist */
	read: (path: string) => Promise<string | null>
	write: (path: string, contents: string) => Promise<void>
	/** replaces the destination */
	move: (from: string, to: string) => Promise<void>
	remove: (path: string) => Promise<void>
	ensureDirectory: (path: string) => Promise<void>
}

export interface LegacyStorage {
	getItem: (key: string) => Promise<string | null>
	removeItem: (key: string) => Promise<void>
}

export function createFileStorageCore(
	files: FileOps,
	directory: string,
	legacy: LegacyStorage,
	onError: (error: unknown) => void
) {
	const pathFor = (name: string) => `${directory}${name}.json`
	const queued = new Map<string, string>()
	const writers = new Map<string, Promise<void>>()

	const writeSafely = async (name: string, value: string) => {
		await files.ensureDirectory(directory)
		const temporary = `${pathFor(name)}.tmp`
		// write beside the real file first, so a crash never leaves half a library
		await files.write(temporary, value)
		await files.move(temporary, pathFor(name))
	}

	const setItem = (name: string, value: string): Promise<void> => {
		queued.set(name, value)
		let writer = writers.get(name)
		if (!writer) {
			// one writer per file; bursts of changes collapse into the latest value
			writer = (async () => {
				try {
					while (queued.has(name)) {
						const next = queued.get(name) as string
						queued.delete(name)
						await writeSafely(name, next)
					}
				} catch (error) {
					queued.delete(name)
					onError(error)
				} finally {
					writers.delete(name)
				}
			})()
			writers.set(name, writer)
		}
		return writer
	}

	return {
		getItem: async (name: string): Promise<string | null> => {
			let fileUnreadable = false
			try {
				const saved = (await files.read(pathFor(name))) ?? (await files.read(`${pathFor(name)}.tmp`))
				if (saved !== null) return saved
			} catch (error) {
				fileUnreadable = true
				onError(error)
			}
			// first run after the update: copy what the old storage still has. The old copy
			// stays, so going back to an earlier version of the app still finds it.
			try {
				const old = await legacy.getItem(name)
				// never write an old copy over a newer file we merely failed to read
				if (old !== null && !fileUnreadable) await writeSafely(name, old)
				return old
			} catch (error) {
				onError(error)
				return null
			}
		},
		setItem,
		removeItem: async (name: string): Promise<void> => {
			queued.delete(name)
			await writers.get(name)
			await files.remove(pathFor(name))
			await legacy.removeItem(name)
		},
	}
}
