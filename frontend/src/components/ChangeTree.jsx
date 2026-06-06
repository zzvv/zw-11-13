import { useState, useEffect } from 'react'
import { GitCommit, ArrowRight, ChevronDown, ChevronRight, Plus, Edit3, Trash2 } from 'lucide-react'
import axios from 'axios'
import moment from 'moment'

const FIELD_LABEL_FALLBACK = {
  amount: '合同金额',
  expiryDate: '到期日期',
  paymentMethod: '付款方式',
  relatedOrderNo: '关联订单编号',
  remarks: '备注',
  contractNo: '合同编号',
  name: '合同名称',
  type: '合同类型',
  signDate: '签订日期',
  effectiveDate: '生效日期',
  relatedProjectNo: '关联项目编号'
}

function formatValue(val, field) {
  if (val === '' || val === null || val === undefined) return '(空)'
  if ((field === 'expiryDate' || field === 'signDate' || field === 'effectiveDate') && typeof val === 'string' && val.includes('T')) {
    return moment(val).format('YYYY-MM-DD')
  }
  if (field === 'amount' && !isNaN(Number(val))) {
    return `¥${Number(val).toLocaleString()}`
  }
  return String(val)
}

export default function ChangeTree({ contractId }) {
  const [records, setRecords] = useState([])
  const [expanded, setExpanded] = useState({})

  const fetchRecords = async () => {
    const res = await axios.get(`/api/changes/contract/${contractId}`)
    setRecords(res.data.data || [])
  }

  useEffect(() => { fetchRecords() }, [contractId])

  const toggleExpand = (id) => {
    setExpanded(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const typeColor = {
    '金额调整': 'bg-primary-100 text-primary-700',
    '延期': 'bg-warning-100 text-warning-700',
    '付款方式变更': 'bg-info-100 text-info-700',
    '关联订单变更': 'bg-purple-100 text-purple-700',
    '备注变更': 'bg-gray-100 text-gray-700',
    '信息更新': 'bg-blue-100 text-blue-700',
    '补充协议': 'bg-success-100 text-success-700',
    '终止': 'bg-danger-100 text-danger-700'
  }

  const changeTypeMeta = {
    add: { label: '新增', icon: Plus, color: 'text-success-600 bg-success-50 border-success-200' },
    modify: { label: '修改', icon: Edit3, color: 'text-primary-600 bg-primary-50 border-primary-200' },
    delete: { label: '删除', icon: Trash2, color: 'text-danger-600 bg-danger-50 border-danger-200' }
  }

  const renderChangeItem = (change, idx) => {
    const meta = changeTypeMeta[change.changeType] || changeTypeMeta.modify
    const Icon = meta.icon
    const fieldLabel = change.fieldLabel || FIELD_LABEL_FALLBACK[change.field] || change.field

    if (change.changeType === 'add') {
      return (
        <div key={idx} className={`p-3 rounded-lg border ${meta.color}`}>
          <div className="flex items-center gap-2 mb-1">
            <Icon size={14} />
            <span className="font-medium text-xs">{meta.label}</span>
            <span className="text-xs font-semibold">{fieldLabel}</span>
          </div>
          <div className="text-sm pl-6">
            <span className="font-semibold text-success-700">+ {formatValue(change.newValue, change.field)}</span>
          </div>
        </div>
      )
    }

    if (change.changeType === 'delete') {
      return (
        <div key={idx} className={`p-3 rounded-lg border ${meta.color}`}>
          <div className="flex items-center gap-2 mb-1">
            <Icon size={14} />
            <span className="font-medium text-xs">{meta.label}</span>
            <span className="text-xs font-semibold">{fieldLabel}</span>
          </div>
          <div className="text-sm pl-6">
            <span className="line-through text-danger-700">- {formatValue(change.oldValue, change.field)}</span>
          </div>
        </div>
      )
    }

    return (
      <div key={idx} className={`p-3 rounded-lg border ${meta.color}`}>
        <div className="flex items-center gap-2 mb-1">
          <Icon size={14} />
          <span className="font-medium text-xs">{meta.label}</span>
          <span className="text-xs font-semibold">{fieldLabel}</span>
        </div>
        <div className="text-sm pl-6 flex items-center gap-2 flex-wrap">
          <span className="line-through text-gray-500">{formatValue(change.oldValue, change.field)}</span>
          <ArrowRight size={14} className="text-gray-400 flex-shrink-0" />
          <span className="font-semibold text-primary-700">{formatValue(change.newValue, change.field)}</span>
        </div>
      </div>
    )
  }

  const getChangesList = (record) => {
    if (Array.isArray(record.changes)) return record.changes
    if (record.changes && record.changes.field) {
      const oldVal = record.changes.oldValue
      const newVal = record.changes.newValue
      const oldEmpty = oldVal === '' || oldVal === null || oldVal === undefined
      const newEmpty = newVal === '' || newVal === null || newVal === undefined
      let ct = 'modify'
      if (oldEmpty && !newEmpty) ct = 'add'
      else if (!oldEmpty && newEmpty) ct = 'delete'
      return [{
        field: record.changes.field,
        fieldLabel: FIELD_LABEL_FALLBACK[record.changes.field] || record.changes.field,
        changeType: ct,
        oldValue: oldVal,
        newValue: newVal
      }]
    }
    return []
  }

  return (
    <div className="space-y-3">
      {records.length === 0 && (
        <div className="text-center text-gray-400 py-8">暂无变更记录</div>
      )}
      {records.map((record, i) => {
        const changes = getChangesList(record)
        return (
          <div key={record._id} className="card py-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                <GitCommit size={16} className="text-primary-500" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${typeColor[record.changeType] || 'bg-gray-100 text-gray-600'}`}>
                    {record.changeType}
                  </span>
                  <span className="text-xs text-gray-400">v{record.previousVersion} → v{record.version}</span>
                  <span className="text-xs text-gray-400 ml-auto">{moment(record.changedAt).format('YYYY-MM-DD HH:mm')}</span>
                </div>
                <div className="mt-2 text-sm">
                  <span className="font-medium">{record.changedBy}</span>
                  <span className="text-gray-500"> · {record.reason}</span>
                </div>
                {changes.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {changes.map((c, idx) => renderChangeItem(c, idx))}
                  </div>
                )}
                {record.snapshot && (
                  <button
                    onClick={() => toggleExpand(record._id)}
                    className="mt-3 text-xs text-primary-600 hover:text-primary-700 flex items-center gap-1"
                  >
                    {expanded[record._id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    {expanded[record._id] ? '收起快照' : '查看快照'}
                  </button>
                )}
                {expanded[record._id] && record.snapshot && (
                  <pre className="mt-2 text-xs bg-gray-50 rounded-lg p-3 overflow-auto max-h-48">
                    {JSON.stringify(record.snapshot, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
