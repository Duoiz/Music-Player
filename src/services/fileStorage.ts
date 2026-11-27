import AsyncStorage from '@react-native-async-storage/async-storage'
import * as FileSystem from 'expo-file-system/legacy'
import { createJSONStorage } from 'zustand/middleware'
import { createFileStorageCore, type FileOps } from './fileStorageCore'
import { logFailure } from '../stores/apiLogStore'

const files: FileOps = {
	read: async (path) => {
		const info = await FileSystem.getInfoAsync(path)
		return info.exists ? FileSystem.readAsStringAsync(path) : null
	},
	write: (path, contents) => FileSystem.writeAsStringAsync(path, contents),
	move: async (from, to) => {
		await FileSystem.deleteAsync(to, { idempotent: true })
		await FileSystem.moveAsync({ from, to })
	},
	remove: (path) => FileSystem.deleteAsync(path, { idempotent: true }),
	ensureDirectory: async (path) => {
		await FileSystem.makeDirectoryAsync(path, { intermediates: true })
	},
}

const core = createFileStorageCore(files, `${FileSystem.documentDirectory}state/`, AsyncStorage, (error) => {
	logFailure('storage', error, { kind: 'storage' })
})

/** Use for any store that grows with the size of the music library. */
export const fileStorage = <S>() => createJSONStorage<S>(() => core)
