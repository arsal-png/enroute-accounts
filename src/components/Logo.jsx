import React from 'react'
// full = wordmark logo (from enrouteconsultants.com); otherwise the pin icon
export default function Logo({ size = 36, full }) {
  if (full) return <img src="./logo.png" alt="Enroute Consultants" style={{ height: size, width: 'auto', display: 'block' }} />
  return <img src="./icon.png" alt="" style={{ width: size, height: size, borderRadius: 10, background: '#fff', display: 'block' }} />
}
