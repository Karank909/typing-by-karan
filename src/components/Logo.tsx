// Karan Typing & Computer Institute logo: keycap with K and क (final logo, Dec 2026).
export const BRAND = 'Karan Typing & Computer Institute'
export function LogoMark({ size = 40 }: { size?: number }) {
  return <img className="logo-mark" src="/brand/key128.png" width={size} height={size} alt="" aria-hidden="true" style={{ borderRadius: size * 0.2 }} />
}

export function Wordmark() {
  return <span className="wordmark"><b>KARAN</b></span>
}
