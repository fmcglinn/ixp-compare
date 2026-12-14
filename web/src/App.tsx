import { useEffect, useMemo, useState } from 'react'
import { AsnTab } from './components/AsnTab'
import { ErrorBox, Loading } from './components/common'
import { CompositionTab } from './components/CompositionTab'
import { FacilitiesTab } from './components/FacilitiesTab'
import { FacilityPeersTab } from './components/FacilityPeersTab'
import { Footer } from './components/Footer'
import { IxPicker } from './components/IxPicker'
import { OverlapTab } from './components/OverlapTab'
import { OverviewTab } from './components/OverviewTab'
import {
  loadFacIndex,
  loadIndex,
  loadMembership,
  loadMeta,
  loadNetBucket,
  type Resource,
  useDetails,
  useFacDetails,
  useIxDetails,
  useResource,
} from './data/load'
import type { NetRecord } from './data/types'
import { ThemeToggle } from './components/ThemeToggle'
import { IxOrderProvider } from './components/ixOrder'
import { mergeNetworks } from './lib/metrics'
import { parseUrlState, serializeUrlState } from './lib/urlState'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'overlap', label: 'Overlap' },
  { id: 'composition', label: 'Composition' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'facpeers', label: 'Facility peers' },
  { id: 'asn', label: 'My ASN' },
] as const

type TabId = (typeof TABS)[number]['id']

/** Tabs with something to show before any IX is selected. */
const WORKS_WITHOUT_IX: ReadonlySet<TabId> = new Set(['facpeers', 'asn'])

const isTab = (t: string | null): t is TabId => TABS.some((x) => x.id === t)

function initialState() {
  const s = parseUrlState(window.location.search)
  return { ix: s.ix, fac: s.fac, asn: s.asn, tab: isTab(s.tab) ? s.tab : ('overview' as TabId) }
}

function App() {
  const [init] = useState(initialState)
  const [selected, setSelected] = useState<number[]>(init.ix)
  const [facIds, setFacIds] = useState<number[]>(init.fac)
  const [asn, setAsn] = useState<number | null>(init.asn)
  const [tab, setTab] = useState<TabId>(init.tab)

  const index = useResource(loadIndex)
  const meta = useResource(loadMeta)
  const details = useIxDetails(selected)
  const facIndex = useResource(loadFacIndex, tab === 'facpeers')
  const facDetails = useFacDetails(tab === 'facpeers' ? facIds : [])
  const membership = useResource(loadMembership, tab === 'asn')
  const bucket = useDetails(tab === 'asn' && asn !== null ? [asn] : [], loadNetBucket)

  useEffect(() => {
    const qs = serializeUrlState({ ix: selected, fac: facIds, asn, tab: tab === 'overview' ? null : tab })
    const url = `${window.location.pathname}${qs}${window.location.hash}`
    if (url !== `${window.location.pathname}${window.location.search}${window.location.hash}`)
      window.history.replaceState(window.history.state, '', url)
  }, [selected, facIds, asn, tab])

  const ready = details.loading.length === 0
  const ixs = details.items
  // Network info comes with each IX and facility file, for its own ASNs. Only the files on screen
  // are loaded, so this covers every ASN a tab shows.
  const nets = useMemo(
    () => mergeNetworks([...ixs.map((ix) => ix.networks), ...facDetails.items.map((f) => f.networks)]),
    [ixs, facDetails.items],
  )
  // The entered network's own record, from its bucket; null when the bucket has no entry for it.
  const record = useMemo((): Resource<NetRecord | null> => {
    if (asn === null) return { status: 'idle' }
    const error = bucket.errors[0]
    if (error) return { status: 'error', error: error.error }
    const file = bucket.items[0]
    return file ? { status: 'ok', value: file[String(asn)] ?? null } : { status: 'loading' }
  }, [asn, bucket])

  function body() {
    if (!WORKS_WITHOUT_IX.has(tab) && selected.length === 0)
      return <p className="note callout">Search above and select one or more IXs to compare.</p>
    if (!ready) return <Loading what={`IX data (${details.loading.join(', ')})`} />
    if (!WORKS_WITHOUT_IX.has(tab) && ixs.length === 0) return null
    switch (tab) {
      case 'overview':
        return <OverviewTab ixs={ixs} />
      case 'overlap':
        return <OverlapTab ixs={ixs} nets={nets} />
      case 'facilities':
        return <FacilitiesTab ixs={ixs} />
      case 'composition':
        return <CompositionTab ixs={ixs} nets={nets} />
      case 'facpeers':
        if (facIndex.status === 'error')
          return <ErrorBox>Could not load the facility list: {facIndex.error}</ErrorBox>
        if (facIndex.status !== 'ok') return <Loading what="the facility list" />
        return (
          <FacilityPeersTab
            ixs={ixs}
            nets={nets}
            facs={facIndex.value}
            details={facDetails}
            selected={facIds}
            onChange={setFacIds}
          />
        )
      case 'asn':
        if (membership.status === 'error')
          return <ErrorBox>Could not load IX membership: {membership.error}</ErrorBox>
        if (membership.status !== 'ok') return <Loading what="IX membership" />
        return (
          <AsnTab
            ixs={ixs}
            nets={nets}
            membership={membership.value}
            record={record}
            asn={asn}
            onAsnChange={setAsn}
          />
        )
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="header-title">
          <h1>
            <a href={import.meta.env.BASE_URL} className="home-link">
              IXP Compare
            </a>
          </h1>
          <span className="muted small">Compare Internet Exchanges using PeeringDB data</span>
        </div>
        <ThemeToggle />
      </header>

      {index.status === 'loading' && <Loading what="IX index" />}
      {index.status === 'error' && <ErrorBox>Could not load the IX index: {index.error}</ErrorBox>}
      {meta.status === 'error' && <ErrorBox>Could not load export metadata: {meta.error}</ErrorBox>}
      {index.status === 'ok' && <IxPicker index={index.value} selected={selected} onChange={setSelected} />}

      {details.errors.map((e) => (
        <ErrorBox key={e.id}>
          IX {e.id}: {e.error}
        </ErrorBox>
      ))}

      <nav className="tabs" role="tablist" aria-label="Views">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? 'tab active' : 'tab'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className="panel" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)?.label}>
        <IxOrderProvider ids={selected}>{body()}</IxOrderProvider>
      </main>

      <Footer meta={meta} />
    </div>
  )
}

export default App
