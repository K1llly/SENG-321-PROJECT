import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Badge, Card, Empty, Field, Loading, StatCard, Table } from '../components/ui'
import { api } from '../lib/api'
import type { ClassRoom } from '../types'

export default function ClassesPage() {
  const [classes, setClasses] = useState<ClassRoom[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState('30')
  const [busy, setBusy] = useState(false)

  async function load() {
    setLoading(true)
    try {
      setClasses(await api.classes.list())
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to load classes')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.classes.create({ name, capacity: Number(capacity) })
      setName('')
      setCapacity('30')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Failed to create class')
    } finally {
      setBusy(false)
    }
  }

  const totalCapacity = classes.reduce((sum, item) => sum + item.capacity, 0)
  const totalEnrolled = classes.reduce((sum, item) => sum + item.enrolled, 0)
  const fullClasses = classes.filter((item) => item.remainingCapacity === 0).length

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-ink">Classes &amp; Capacity</h1>
          <p className="text-sm text-muted">Sections, capacity and current occupancy.</p>
        </div>
      </div>

      <Alert kind="error">{error}</Alert>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Classes" value={classes.length} />
        <StatCard label="Total capacity" value={totalCapacity} />
        <StatCard label="Enrolled" value={totalEnrolled} hint={totalCapacity ? `${Math.round((totalEnrolled / totalCapacity) * 100)}% occupancy` : undefined} />
        <StatCard label="Full classes" value={fullClasses} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card title="Classes">
          {loading ? (
            <Loading />
          ) : classes.length === 0 ? (
            <Empty>No classes yet.</Empty>
          ) : (
            <Table head={['Class', 'Capacity', 'Enrolled', 'Remaining', 'Status', '']}>
              {classes.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2 font-medium text-ink">{item.name}</td>
                  <td className="px-3 py-2">{item.capacity}</td>
                  <td className="px-3 py-2">{item.enrolled}</td>
                  <td className="px-3 py-2">{item.remainingCapacity}</td>
                  <td className="px-3 py-2">
                    <Badge tone={item.remainingCapacity === 0 ? 'red' : 'green'}>
                      {item.remainingCapacity === 0 ? 'Full' : 'Available'}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Link className="btn-ghost px-3 py-1" to={`/dashboard/classes/${item.id}`}>
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Card>

        <Card title="Create class" subtitle="Capacity must be greater than 0 (otherwise 400).">
          <form className="space-y-4" onSubmit={create}>
            <Field label="Class name">
              <input className="input" value={name} onChange={(event) => setName(event.target.value)} required />
            </Field>
            <Field label="Capacity">
              <input
                className="input"
                type="number"
                min={1}
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
                required
              />
            </Field>
            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? 'Saving…' : 'Save class'}
            </button>
          </form>
        </Card>
      </div>
    </div>
  )
}
