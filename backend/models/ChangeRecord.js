const mongoose = require('mongoose');

const changeItemSchema = new mongoose.Schema({
  field: { type: String, required: true },
  fieldLabel: { type: String, required: true },
  changeType: { type: String, enum: ['add', 'modify', 'delete'], required: true },
  oldValue: { type: mongoose.Schema.Types.Mixed },
  newValue: { type: mongoose.Schema.Types.Mixed }
}, { _id: false });

const changeRecordSchema = new mongoose.Schema({
  contractId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contract', required: true },
  changeType: { type: String, enum: ['金额调整', '延期', '付款方式变更', '关联订单变更', '备注变更', '信息更新', '补充协议', '终止'], required: true },
  version: { type: Number, required: true },
  previousVersion: { type: Number, required: true },
  changes: [changeItemSchema],
  reason: { type: String, required: true },
  changedBy: { type: String, required: true },
  changedAt: { type: Date, default: Date.now },
  snapshot: { type: mongoose.Schema.Types.Mixed }
}, { timestamps: true });

module.exports = mongoose.model('ChangeRecord', changeRecordSchema);
