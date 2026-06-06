const express = require('express');
const router = express.Router();
const Contract = require('../models/Contract');
const ChangeRecord = require('../models/ChangeRecord');

const FIELD_LABELS = {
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
  relatedProjectNo: '关联项目编号',
  'partyA.name': '甲方名称',
  'partyA.contact': '甲方联系人',
  'partyA.address': '甲方地址',
  'partyB.name': '乙方名称',
  'partyB.contact': '乙方联系人',
  'partyB.address': '乙方地址'
};

const TRACKED_FIELDS = [
  'amount', 'expiryDate', 'paymentMethod', 'relatedOrderNo', 'remarks',
  'contractNo', 'name', 'type', 'signDate', 'effectiveDate', 'relatedProjectNo',
  'partyA.name', 'partyA.contact', 'partyA.address',
  'partyB.name', 'partyB.contact', 'partyB.address'
];

function getNestedValue(obj, path) {
  return path.split('.').reduce((o, k) => (o || {})[k], obj);
}

function normalizeValue(val) {
  if (val instanceof Date) return val.toISOString();
  if (val === undefined || val === null) return '';
  return String(val);
}

function detectChanges(oldDoc, newData) {
  const changes = [];
  for (const field of TRACKED_FIELDS) {
    const oldVal = normalizeValue(getNestedValue(oldDoc, field));
    const newVal = normalizeValue(getNestedValue(newData, field));
    if (oldVal !== newVal) {
      const oldEmpty = oldVal === '';
      const newEmpty = newVal === '';
      let changeType;
      if (oldEmpty && !newEmpty) changeType = 'add';
      else if (!oldEmpty && newEmpty) changeType = 'delete';
      else changeType = 'modify';
      changes.push({
        field,
        fieldLabel: FIELD_LABELS[field] || field,
        changeType,
        oldValue: oldVal,
        newValue: newVal
      });
    }
  }
  return changes;
}

function determineChangeType(changes) {
  if (changes.length === 0) return '信息更新';
  const fields = changes.map(c => c.field);
  if (fields.length === 1) {
    if (fields[0] === 'amount') return '金额调整';
    if (fields[0] === 'expiryDate') return '延期';
    if (fields[0] === 'paymentMethod') return '付款方式变更';
    if (fields[0] === 'relatedOrderNo') return '关联订单变更';
    if (fields[0] === 'remarks') return '备注变更';
  }
  return '信息更新';
}

// 获取合同列表（支持筛选排序）
router.get('/', async (req, res) => {
  try {
    const { type, status, minAmount, maxAmount, expiryStart, expiryEnd, sortBy, order, keyword } = req.query;
    const filter = {};

    if (type) filter.type = type;
    if (status) filter.status = status;
    if (minAmount || maxAmount) {
      filter.amount = {};
      if (minAmount) filter.amount.$gte = Number(minAmount);
      if (maxAmount) filter.amount.$lte = Number(maxAmount);
    }
    if (expiryStart || expiryEnd) {
      filter.expiryDate = {};
      if (expiryStart) filter.expiryDate.$gte = new Date(expiryStart);
      if (expiryEnd) filter.expiryDate.$lte = new Date(expiryEnd);
    }
    if (keyword) {
      filter.$or = [
        { name: { $regex: keyword, $options: 'i' } },
        { contractNo: { $regex: keyword, $options: 'i' } },
        { 'partyA.name': { $regex: keyword, $options: 'i' } },
        { 'partyB.name': { $regex: keyword, $options: 'i' } }
      ];
    }

    const sort = {};
    if (sortBy) sort[sortBy] = order === 'desc' ? -1 : 1;
    else sort.createdAt = -1;

    const contracts = await Contract.find(filter).sort(sort);
    res.json({ success: true, data: contracts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 获取单个合同
router.get('/:id', async (req, res) => {
  try {
    const contract = await Contract.findById(req.params.id);
    if (!contract) return res.status(404).json({ success: false, message: '合同不存在' });
    res.json({ success: true, data: contract });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 创建合同
router.post('/', async (req, res) => {
  try {
    const contract = new Contract(req.body);
    await contract.save();
    res.status(201).json({ success: true, data: contract });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// 更新合同
router.put('/:id', async (req, res) => {
  try {
    const { changeReason, changedBy, ...updateData } = req.body;
    const oldContract = await Contract.findById(req.params.id);
    if (!oldContract) return res.status(404).json({ success: false, message: '合同不存在' });

    const changes = detectChanges(oldContract.toObject(), updateData);

    if (changes.length > 0) {
      const previousVersion = oldContract.version || 1;
      const newVersion = previousVersion + 1;
      updateData.version = newVersion;

      const record = new ChangeRecord({
        contractId: req.params.id,
        changeType: determineChangeType(changes),
        version: newVersion,
        previousVersion,
        changes,
        reason: changeReason || '合同信息更新',
        changedBy: changedBy || '系统',
        snapshot: oldContract.toObject()
      });
      await record.save();
    }

    const contract = await Contract.findByIdAndUpdate(req.params.id, updateData, { new: true });
    res.json({ success: true, data: contract });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// 删除合同
router.delete('/:id', async (req, res) => {
  try {
    await Contract.findByIdAndDelete(req.params.id);
    await require('../models/PaymentPlan').deleteMany({ contractId: req.params.id });
    await ChangeRecord.deleteMany({ contractId: req.params.id });
    res.json({ success: true, message: '合同已删除' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// 批量导入
router.post('/import', async (req, res) => {
  try {
    const { contracts } = req.body;
    const result = await Contract.insertMany(contracts, { ordered: false });
    res.json({ success: true, data: result });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

module.exports = router;
