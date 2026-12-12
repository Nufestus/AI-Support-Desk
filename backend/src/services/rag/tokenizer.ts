import { AutoTokenizer, env } from '@huggingface/transformers'
import type { TextTokenizer } from './types'

export const TOKENIZER_MODEL = 'Xenova/all-MiniLM-L6-v2'
// The tokenizer advertises 512 positions, but this sentence embedding model uses 256.
export const MODEL_INPUT_LIMIT = 256

if (process.env.TRANSFORMERS_CACHE) env.cacheDir = process.env.TRANSFORMERS_CACHE

let tokenizerPromise: Promise<TextTokenizer> | undefined

async function initializeTokenizer(): Promise<TextTokenizer> {
	try {
		const tokenizer = await AutoTokenizer.from_pretrained(TOKENIZER_MODEL)
		return {
			inputLimit: Math.min(MODEL_INPUT_LIMIT, Number(tokenizer.model_max_length)),
			countTokens(text, addSpecialTokens = true) {
				// encode returns every token without padding or truncation, unlike a model pipeline.
				return tokenizer.encode(text, { add_special_tokens: addSpecialTokens }).length
			},
		}
	} catch (error) {
		tokenizerPromise = undefined
		throw new Error(`Unable to load tokenizer ${TOKENIZER_MODEL}. Check network access or its local cache.`, {
			cause: error,
		})
	}
}

export function getTokenizer(): Promise<TextTokenizer> {
	tokenizerPromise ??= initializeTokenizer()
	return tokenizerPromise
}
