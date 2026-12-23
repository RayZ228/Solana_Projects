import { useId } from 'react'

export function SparkLogo({ size = 28, className = '' }: { size?: number; className?: string }) {
  const gradId = useId()
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#a66bff" />
          <stop offset="1" stopColor="#19f0a8" />
        </linearGradient>
      </defs>
      <path d="M36 6 14 36h14l-4 22 26-32H36l4-20z" fill={`url(#${gradId})`} />
    </svg>
  )
}
