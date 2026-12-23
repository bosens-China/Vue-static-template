import { flushOverflowError, MAX_FLUSH_ITERATIONS, NO_ERR } from './dep.js'

export interface SchedulerJob {
  (): void
  readonly id: number
}

const resolvedPromise = Promise.resolve()
const jobQueue = new Set<SchedulerJob>()

let isFlushing = false
let currentFlushPromise: Promise<void> | null = null

function flushWatcherJobs(): void {
  if (isFlushing) return
  isFlushing = true
  let firstError: unknown = NO_ERR
  const counts = new Map<SchedulerJob, number>()
  try {
    outer: while (jobQueue.size > 0) {
      const jobs = [...jobQueue].sort((a, b) => a.id - b.id)
      jobQueue.clear()
      for (const job of jobs) {
        const seen = (counts.get(job) ?? 0) + 1
        if (seen > MAX_FLUSH_ITERATIONS) {
          jobQueue.clear()
          if (firstError === NO_ERR) firstError = flushOverflowError()
          break outer
        }
        counts.set(job, seen)
        try {
          job()
        } catch (err) {
          if (firstError === NO_ERR) firstError = err
        }
      }
    }
  } finally {
    isFlushing = false
    currentFlushPromise = null
  }
  if (firstError !== NO_ERR) throw firstError
}

export function queueWatcherJob(job: SchedulerJob): void {
  jobQueue.add(job)
  if (!currentFlushPromise) {
    currentFlushPromise = resolvedPromise.then(flushWatcherJobs)
  }
}

export function cancelWatcherJob(job: SchedulerJob): void {
  jobQueue.delete(job)
}

export function nextTick<T = void, R = void>(
  this: T,
  fn?: (this: T) => R | PromiseLike<R>,
): Promise<Awaited<R>> {
  const p = currentFlushPromise ?? resolvedPromise
  return fn
    ? (p.then(this ? fn.bind(this) : (fn as () => R | PromiseLike<R>)) as Promise<Awaited<R>>)
    : (p as Promise<Awaited<R>>)
}
