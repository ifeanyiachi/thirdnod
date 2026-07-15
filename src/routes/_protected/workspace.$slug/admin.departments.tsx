import { createFileRoute } from '@tanstack/react-router'
import { DepartmentsSection } from '@/components/workspace/settings'
import { PageHeader } from '@/components/workspace/page-header'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/admin/departments',
)({
  component: AdminDepartmentsPage,
})

function AdminDepartmentsPage() {
  const { workspace } = Route.useRouteContext()

  return (
    <>
      <PageHeader title="Departments" className="mb-8" />
      <DepartmentsSection workspace={workspace} />
    </>
  )
}
