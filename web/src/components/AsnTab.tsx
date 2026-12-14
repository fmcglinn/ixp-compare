import { useMemo, useState } from 'react'
import type { Resource } from '../data/load'
import type { IxDetail, Membership, NetRecord, Networks } from '../data/types'
import { asnView, type AsnIxView } from '../lib/asnView'
import type { CsvCell } from '../lib/csv'
import { fmtInt } from '../lib/format'
import { fieldKeys, NOT_STATED } from '../lib/metrics'
import { parseAsn } from '../lib/urlState'
import { sharedKeyOrder } from '../lib/compositionOrder'
import { useIxOrdinal } from '../lib/ixOrderContext'
import { AsnLink, CsvButton, ErrorBox, IxLink, Loading, NotStated, SectionHead, ScrollBox } from './common'
import { GroupedBars, type BarGroup } from './GroupedBars'
import { IxSwatch } from './ixOrder'
import { ReachBars } from './ReachBars'

const cellText = (v: string) => (v === NOT_STATED ? <NotStated /> : v)

function NewReachList({ view, ix, nets }: { view: AsnIxView; ix: IxDetail; nets: Networks }) {
  const [open, setOpen] = useState(false)
  const rows = () =>
    view.newReach.map((asn) => {
      const info = nets[String(asn)]
      return {
        asn,
        name: info?.name ?? NOT_STATED,
        type: fieldKeys(info, 'info_types').join(', '),
        policy: fieldKeys(info, 'policy_general')[0],
      }
    })
  return (
    <div className="reach">
      <div className="section-tools">
        <button type="button" className="btn btn-small" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾' : '▸'} New reach at {ix.name} ({fmtInt(view.newReach.length)})
        </button>
        <CsvButton
          kind={`new-reach-${ix.id}`}
          ixIds={[ix.id]}
          headers={['ASN', 'Name', 'Type', 'Policy']}
          rows={() => rows().map((r): CsvCell[] => [r.asn, r.name, r.type, r.policy])}
        />
      </div>
      {open && (
        <ScrollBox className="reach-scroll">
          <table className="grid">
            <thead>
              <tr>
                <th scope="col" className="num">
                  ASN
                </th>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Policy</th>
              </tr>
            </thead>
            <tbody>
              {rows().map((r) => (
                <tr key={r.asn}>
                  <td className="num">
                    <AsnLink asn={r.asn} />
                  </td>
                  <td>{cellText(r.name)}</td>
                  <td>{cellText(r.type)}</td>
                  <td>{cellText(r.policy)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollBox>
      )}
    </div>
  )
}

export function AsnTab({
  ixs,
  nets,
  membership,
  record,
  asn,
  onAsnChange,
}: {
  ixs: IxDetail[]
  /** Network info for the members of the selected IXs. */
  nets: Networks
  membership: Membership
  /** The entered ASN's network record from its bucket; null when PeeringDB has no such network. */
  record: Resource<NetRecord | null>
  asn: number | null
  onAsnChange: (asn: number | null) => void
}) {
  const [text, setText] = useState(asn === null ? '' : `AS${asn}`)
  const invalid = text.trim() !== '' && parseAsn(text) === null
  const view = useMemo(
    () =>
      asn === null || record.status !== 'ok'
        ? null
        : asnView(asn, record.value ?? undefined, membership, ixs, nets),
    [asn, record, membership, ixs, nets],
  )
  const ids = ixs.map((ix) => ix.id)
  const ordOf = useIxOrdinal(ixs)

  const policyGroups = (): BarGroup[] => {
    if (view?.kind !== 'ok') return []
    const comps = view.perIx.map((v) => v.newReachByPolicy)
    return sharedKeyOrder(comps).map((key) => ({
      key,
      label: cellText(key),
      text: key,
      bars: view.perIx.map((v, i) => {
        const e = v.newReachByPolicy.entries.find((x) => x.key === key)
        return { ixId: v.ixId, ordinal: ordOf(v.ixId), name: ixs[i].name, count: e?.count ?? 0, pct: e?.pct ?? 0 }
      }),
    }))
  }
  const anyNewReach = view?.kind === 'ok' && view.perIx.some((v) => v.newReach.length > 0)

  return (
    <section>
      <SectionHead title="My ASN">
        {view?.kind === 'ok' && (
          <CsvButton
            kind={`asn-${view.asn}`}
            ixIds={ids}
            headers={['IX id', 'IX', 'Already on it', 'Members', 'Already shared', 'New reach', 'New reach by policy']}
            rows={() =>
              view.perIx.map((v, i) => [
                v.ixId,
                ixs[i].name,
                v.alreadyOnThisIx ? 'yes' : 'no',
                v.members.length,
                v.alreadyShared.length,
                v.newReach.length,
                v.newReachByPolicy.entries.map((e) => `${e.key}: ${e.count}`).join('; '),
              ])
            }
          />
        )}
      </SectionHead>
      <div className="filters">
        <input
          className="input"
          inputMode="text"
          placeholder="AS65001 or 65001"
          aria-label="Your ASN"
          aria-invalid={invalid}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            const parsed = parseAsn(e.target.value)
            if (parsed !== null || e.target.value.trim() === '') onAsnChange(parsed)
          }}
        />
        {invalid && <span className="error-inline">Not a valid ASN.</span>}
      </div>

      {asn === null && <p className="note">Enter your ASN to see what each selected IX would add.</p>}
      {asn !== null && record.status === 'loading' && <Loading what={`the network record for AS${asn}`} />}
      {asn !== null && record.status === 'error' && (
        <ErrorBox>Could not load the network record for AS{asn}: {record.error}</ErrorBox>
      )}

      {view?.kind === 'unknown-asn' && (
        <div className="error" role="alert">
          AS{view.asn} is not in the PeeringDB network export, so there is no IX list for it and nothing
          is computed. Check the ASN, or register the network in PeeringDB.
        </div>
      )}

      {view?.kind === 'ok' && (
        <>
          <p>
            <AsnLink asn={view.asn} /> <strong>{view.net.name}</strong> — on{' '}
            <span className="num">{fmtInt(view.currentIxs.length)}</span> IX
            {view.currentIxs.length === 1 ? '' : 's'} today, reaching{' '}
            <span className="num">{fmtInt(view.peersReachable.size)}</span> networks there.
          </p>
          <p className="note">
            <strong>Already shared</strong>: IX members you already meet at one of your current IXs.{' '}
            <strong>New reach</strong>: members you meet nowhere today. Matched by ASN.
          </p>
          <ReachBars
            rows={view.perIx.map((v, i) => ({
              ixId: v.ixId,
              ordinal: ordOf(v.ixId),
              name: ixs[i].name,
              newReach: v.newReach.length,
              shared: v.alreadyShared.length,
            }))}
          />
          {anyNewReach && (
            <div className="comp-field">
              <h4 title="Peering policy as each network states in PeeringDB">New reach by peering policy</h4>
              <p className="note">Each bar is that IX's share of its own new reach.</p>
              <GroupedBars groups={policyGroups()} label="New reach by policy" unit="network" />
            </div>
          )}
          <ScrollBox>
            <table className="grid">
              <thead>
                <tr>
                  <th scope="col">IX</th>
                  <th scope="col">Already on it</th>
                  <th scope="col" className="num">
                    Members
                  </th>
                  <th scope="col" className="num">
                    Already shared
                  </th>
                  <th scope="col" className="num">
                    New reach
                  </th>
                  <th scope="col" title="Peering policy as each network states in PeeringDB">
                    New reach by policy
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.perIx.map((v, i) => (
                  <tr key={v.ixId}>
                    <td>
                      <span className="ix-head-wrap">
                        <IxSwatch ordinal={ordOf(v.ixId)} />
                        <IxLink id={v.ixId}>{ixs[i].name}</IxLink>
                      </span>
                    </td>
                    <td>{v.alreadyOnThisIx ? 'Yes' : 'No'}</td>
                    <td className="num">{fmtInt(v.members.length)}</td>
                    <td className="num">{fmtInt(v.alreadyShared.length)}</td>
                    <td className="num">{fmtInt(v.newReach.length)}</td>
                    <td>
                      {v.newReachByPolicy.entries.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        <ul className="plain inline">
                          {v.newReachByPolicy.entries.map((e) => (
                            <li key={e.key}>
                              {cellText(e.key)} <span className="num">{fmtInt(e.count)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollBox>
          {view.perIx.map((v, i) =>
            v.newReach.length > 0 ? <NewReachList key={v.ixId} view={v} ix={ixs[i]} nets={nets} /> : null,
          )}
        </>
      )}
    </section>
  )
}
