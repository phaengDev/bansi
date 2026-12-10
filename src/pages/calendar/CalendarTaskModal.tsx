import { useState } from 'react'
import { useT } from '../../context/LanguageContext'
import { postApi } from '../../utils/configApi'
import { getErrorMessage } from '../../utils/useCRUD'
import { Notific } from '../../utils/Notification'
import TaskDetail from '../hr/task/TaskDetail'
import TaskForm from '../hr/task/TaskForm'
import { useTaskProjects, type Task } from '../hr/task/taskApi'

/**
 * ວຽກຂອງກະດານ ມອບໝາຍວຽກ ທີ່ກົດຈາກປະຕິທິນ — ລາຍລະອຽດອັນດຽວກັບໜ້າ ມອບໝາຍວຽກ (ສະຖານະ, ລາຍການຍ່ອຍ, ຄອມເມັນ);
 * ແກ້ໄຂ / ສຳເນົາ = ຟອມເດີມ, ລຶບ = ຖາມກ່ອນ. ໂຫຼດໂປຣເຈັກສະເພາະຕອນເປີດ
 */
const CalendarTaskModal = ({ task, onClose, onChanged }: { task: Task; onClose: () => void; onChanged: () => void }) => {
  const t = useT()
  const { projects, reload: reloadProjects } = useTaskProjects()
  const [form, setForm] = useState<{ edit: Task } | { copy: Task } | null>(null)

  const remove = (row: Task) => Notific.confirm(`${t('taskDeleteOne')} ${row.title}`, async () => {
    try {
      await postApi('/task/bulk', { ids: [row._uuid], action: 'delete' })
      Notific.success('saveSuccessDone')
      onChanged()
      onClose()
    } catch (error) {
      Notific.error(getErrorMessage(error))
    }
  })

  if (form) {
    return (
      <TaskForm task={'edit' in form ? form.edit : null} template={'copy' in form ? form.copy : null} projects={projects}
        onProjectsChanged={reloadProjects} onClose={onClose} onSaved={onChanged}
      />
    )
  }
  return (
    <TaskDetail task={task} onClose={onClose} onChanged={onChanged} onDelete={remove}
      onEdit={(row) => setForm({ edit: row })} onCopy={(row) => setForm({ copy: row })}
    />
  )
}

export default CalendarTaskModal
