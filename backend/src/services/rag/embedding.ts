import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'
import { TOKENIZER_MODEL } from './tokenizer'

let modelPromise: Promise<FeatureExtractionPipeline> | undefined

function getEmbeddingModel() {
	if (!modelPromise) {
		modelPromise = pipeline('feature-extraction', TOKENIZER_MODEL, {
			device: 'cpu',
			dtype: 'q8',
		}).catch((error: unknown) => {
			modelPromise = undefined
			throw error
		})
	}
	return modelPromise
}

export async function embed(text: string): Promise<number[]> {
	const model = await getEmbeddingModel()
	const output = await model(text, { pooling: 'mean', normalize: true })
	return Array.from(output.data as Float32Array)
}
