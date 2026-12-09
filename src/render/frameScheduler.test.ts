import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFrameScheduler } from './frameScheduler.ts'

/** 假的 requestAnimationFrame：先把回调存起来，测试里手动"到下一帧" */
function fakeFrames() {
  const queue: (() => void)[] = []
  return {
    request: (cb: () => void) => queue.push(cb),
    nextFrame: () => queue.splice(0).forEach((cb) => cb()),
    waiting: () => queue.length,
  }
}

test('一帧里 schedule 好几次，只画一次', () => {
  const frames = fakeFrames()
  let draws = 0
  const s = createFrameScheduler(() => draws++, frames.request)
  s.schedule(); s.schedule(); s.schedule()
  assert.equal(frames.waiting(), 1) // 只约了一次下一帧
  assert.equal(draws, 0) // 还没到下一帧，一次都没画
  frames.nextFrame()
  assert.equal(draws, 1)
})

test('画完以后再 schedule，下一帧会再画', () => {
  const frames = fakeFrames()
  let draws = 0
  const s = createFrameScheduler(() => draws++, frames.request)
  s.schedule(); frames.nextFrame()
  s.schedule(); frames.nextFrame()
  assert.equal(draws, 2)
})

test('画的是最新状态：schedule 之后再改数据，画出来的是改完的', () => {
  const frames = fakeFrames()
  let x = 0
  let drawn = -1
  const s = createFrameScheduler(() => { drawn = x }, frames.request)
  x = 1; s.schedule()
  x = 2; s.schedule()
  x = 3; s.schedule()
  frames.nextFrame()
  assert.equal(drawn, 3)
})
