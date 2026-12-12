import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('@huggingface/transformers', () => ({ pipeline: vi.fn(), env: { cacheDir: '/tmp' } }))

let embed: typeof import('../src/services/rag/embedding').embed
const extract = vi.fn()

beforeEach(async () => {
	vi.resetModules()
	vi.resetAllMocks()
	extract.mockResolvedValue({ data: new Float32Array([0.25, 0.5]) })
	vi.mocked(pipeline).mockResolvedValue(extract as unknown as FeatureExtractionPipeline)
	embed = (await import('../src/services/rag/embedding')).embed
})

test('loads the model lazily and reuses it with mean pooling and normalization', async () => {
	expect(pipeline).not.toHaveBeenCalled()
	expect(await embed('First text')).toEqual([0.25, 0.5])
	await embed('Second text')
	expect(pipeline).toHaveBeenCalledTimes(1)
	expect(pipeline).toHaveBeenCalledWith('feature-extraction', 'Xenova/all-MiniLM-L6-v2', {
		device: 'cpu',
		dtype: 'q8',
	})
	expect(extract).toHaveBeenCalledWith('First text', { pooling: 'mean', normalize: true })
})

test('shares model initialization between concurrent embedding calls', async () => {
	await Promise.all([embed('First'), embed('Second')])
	expect(pipeline).toHaveBeenCalledTimes(1)
	expect(extract).toHaveBeenCalledTimes(2)
})

test('allows model initialization to retry after a failure', async () => {
	vi.mocked(pipeline).mockRejectedValueOnce(new Error('Download failed'))
	await expect(embed('First')).rejects.toThrow('Download failed')
	expect(await embed('Second')).toEqual([0.25, 0.5])
	expect(pipeline).toHaveBeenCalledTimes(2)
})

test('keeps the loaded model available after an inference failure', async () => {
	extract.mockRejectedValueOnce(new Error('Inference failed'))
	await expect(embed('First')).rejects.toThrow('Inference failed')
	expect(await embed('Second')).toEqual([0.25, 0.5])
	expect(pipeline).toHaveBeenCalledTimes(1)
})
