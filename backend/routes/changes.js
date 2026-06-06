const express = require('express');
const router = express.Router();
const ChangeRecord = require('../models/ChangeRecord');
const Contract = require('../models/Contract');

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
  relatedProjectNo: '关联项目编号'
};

function normalizeValue(val) {
  if (val instanceof Date) return val.toISOString();
  if (val === undefined || val === null) return '';
  return String(val);
}

router.get('/contract/:contractId', async (req, res) => {
  try {
    const records = await ChangeRecord.find({ contractId: req.params.contractId })
      .sort({ version: -1 });
    res.json({ success: true, data: records });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { contractId, changeType, changes, reason, changedBy } = req.body;
    const contract = await Contract.findById(contractId);
    if (!contract) return res.status(404).json({ success: false, message: '合同不存在' });

    const previousVersion = contract.version;
    const newVersion = previousVersion + 1;

    const processedChanges = (Array.isArray(changes) ? changes : [changes]).map(c => {
      const oldVal = normalizeValue(c.oldValue);
      const newVal = normalizeValue(c.newValue);
      const oldEmpty = oldVal === '';
      const newEmpty = newVal === '';
      let ct;
      if (oldEmpty && !newEmpty) ct = 'add';
      else if (!oldEmpty && newEmpty) ct = 'delete';
      else ct = 'modify';
      return {
        field: c.field,
        fieldLabel: c.fieldLabel || FIELD_LABELS[c.field] || c.field,
        changeType: ct,
        oldValue: oldVal,
        newValue: newVal
      };
    });

    const record = new ChangeRecord({
      contractId,
      changeType,
      version: newVersion,
      previousVersion,
      changes: processedChanges,
      reason,
      changedBy,
      snapshot: contract.toObject()
    });
    await record.save();

    contract.version = newVersion;
    for (const c of processedChanges) {
      if (c.field === 'amount') contract.amount = c.newValue;
      if (c.field === 'expiryDate') contract.expiryDate = c.newValue;
      if (c.field === 'paymentMethod') contract.paymentMethod = c.newValue;
      if (c.field === 'relatedOrderNo') contract.relatedOrderNo = c.newValue;
      if (c.field === 'remarks') contract.remarks = c.newValue;
    }
    await contract.save();

    res.status(201).json({ success: true, data: record });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

router.get('/compare/:contractId/:v1/:v2', async (req, res) => {
  try {
    const { contractId, v1, v2 } = req.params;
    const snap1 = await ChangeRecord.findOne({ contractId, version: Number(v1) }).select('snapshot');
    const snap2 = await ChangeRecord.findOne({ contractId, version: Number(v2) }).select('snapshot');
    res.json({ success: true, data: { v1: snap1?.snapshot, v2: snap2?.snapshot } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
