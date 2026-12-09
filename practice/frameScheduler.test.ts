// 闭卷练习：不要看 src/render/frameScheduler.ts。在 practice/frameScheduler.ts 里写 createFrameScheduler。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFrameScheduler } from './frameScheduler.ts'

/** 假的 requestAnimationFrame：先把回调存起来，测试里手动"到下一帧" */
function fakeFrames() {
  const queue: (() => void)[] = []
  return {
    request: (cb: () => void) => { queue.push(cb) },
    nextFrame: () => queue.splice(0).forEach((cb) => cb()),
    waiting: () => queue.length,
  }
}

test('schedule 当场不画，等到下一帧才画', () => {
  const frames = fakeFrames()
  let draws = 0
  const s = createFrameScheduler(() => draws++, frames.request)
  s.schedule()
  assert.equal(draws, 0)
  frames.nextFrame()
  assert.equal(draws, 1)
})

test('一帧里 schedule 好几次，只约一次、只画一次', () => {
  const frames = fakeFrames()
  let draws = 0
  const s = createFrameScheduler(() => draws++, frames.request)
  s.schedule(); s.schedule(); s.schedule()
  assert.equal(frames.waiting(), 1)
  frames.nextFrame()
  assert.equal(draws, 1)
})

test('画完以后再 schedule，下一帧还会画', () => {
  const frames = fakeFrames()
  let draws = 0
  const s = createFrameScheduler(() => draws++, frames.request)
  s.schedule(); frames.nextFrame()
  s.schedule(); frames.nextFrame()
  assert.equal(draws, 2)
})
