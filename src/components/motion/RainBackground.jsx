import { cn } from '~/lib/utils'

const drops = Array.from({ length: 24 }, (_, index) => ({
  left: `${(index * 37 + 3) % 100}%`,
  animationDelay: `${-(index % 9) * .7}s`,
  animationDuration: `${2.8 + (index % 5) * .6}s`,
  height: `${34 + (index % 4) * 14}px`
}))

export default function RainBackground({ vivid = false, className }) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
    >
      <div className={cn('absolute -right-32 -top-32 size-[36rem] rounded-full blur-3xl', vivid ? 'bg-primary/25' : 'bg-primary/8')} />
      {vivid && (
        <>
          <div className="absolute -bottom-40 -left-24 size-[40rem] rounded-full bg-sky-500/15 blur-3xl" />
          <div className="absolute left-1/2 top-1/3 size-[32rem] -translate-x-1/2 rounded-full bg-indigo-500/10 blur-3xl" />
          <div className="absolute inset-0 bg-linear-to-br from-primary/5 via-transparent to-sky-500/5" />
        </>
      )}
      {drops.map((drop, index) => (
        <span
          key={index}
          style={drop}
          className={cn('not-found-raindrop absolute -top-20 w-[1.5px] rounded-full bg-linear-to-b from-transparent', vivid ? 'via-primary/40 to-primary/80 dark:via-sky-400/30 dark:to-sky-300/60' : 'via-primary/20 to-primary/50 dark:via-primary/10 dark:to-primary/30')}
        />
      ))}
    </div>
  )
}
