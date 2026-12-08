import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const derivePasswordKey = (password: string, salt: string): Promise<Buffer> => {
	return new Promise((resolve, reject) => {
		const options = {
			N: 131072,
			r: 8,
			p: 1,
			maxmem: 256 * 1024 * 1024,
		}

		scrypt(password, salt, 64, options, (error, key) => {
			if (error) {
				reject(error)
				return
			}

			resolve(key)
		})
	})
}

export const hashPassword = async (password: string) => {
	const salt = randomBytes(16).toString('hex')

	const key = await derivePasswordKey(password, salt)

	return `scrypt$${salt}$${key.toString('hex')}`
}

// Unknown accounts still run scrypt so they do not fail faster than real accounts.
const dummyHash = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`

export const verifyPassword = async (password: string, storedHash: string | null | undefined) => {
	const hashToVerify = storedHash ?? dummyHash
	const [algorithm, salt, digest] = hashToVerify.split('$')

	const validAlgorithm = algorithm === 'scrypt'
	const validSalt = /^[a-f0-9]{32}$/.test(salt)
	const validDigest = /^[a-f0-9]{128}$/.test(digest)

	if (!validAlgorithm || !validSalt || !validDigest) {
		return false
	}

	const key = await derivePasswordKey(password, salt)
	const storedKey = Buffer.from(digest, 'hex')

	const passwordMatches = timingSafeEqual(key, storedKey)

	return passwordMatches && Boolean(storedHash)
}
