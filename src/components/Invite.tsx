import { useMemo, useState } from 'react'
import { encode } from 'uqr'
import { KITCHEN_NAME } from '../config'
import { inviteLink } from '../lib/invite'
import { Sheet } from './Sheet'
import { copyText } from './ui'
import './invite.css'

/** The invite link as a QR code, to scan from this screen or print for the fridge. */
export function InviteSheet({ code, onClose }: { code: string; onClose(): void }) {
  const link = inviteLink(code)
  const [copied, setCopied] = useState(false)
  const { size, path } = useMemo(() => {
    const qr = encode(link, { ecc: 'M', border: 0 })
    const path = qr.data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
    return { size: qr.size, path }
  }, [link])

  return (
    <Sheet title={`Join ${KITCHEN_NAME}`} onClose={onClose}>
      <p>Scan this with your phone’s camera. The kitchen code is filled in for you.</p>
      <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code with the invite link" shapeRendering="crispEdges">
        <path d={path} />
      </svg>
      <p className="hint">Anyone with this can join. If you change the kitchen code, print a new one.</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline-grey" onClick={() => window.print()}>
          Print
        </button>
        <button type="button" className="btn btn-outline-grey" onClick={async () => setCopied(await copyText(link))}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Sheet>
  )
}
