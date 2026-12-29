import { useState } from 'react'
import { UserRound } from 'lucide-react'

export default function SellerAvatar({ url }: { url?: string | null }) {
  const [failed, setFailed] = useState(false)
  return url && !failed
    ? <img src={url} alt="" className="size-full rounded-full object-cover" onError={() => setFailed(true)} />
    : <UserRound aria-hidden="true" className="size-6" />
}
