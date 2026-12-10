import re

with open('d:/Digiamplify/backup/mrpsystem/frontend/src/components/jobs/detail/JobComponentConditionModal.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Imports
content = content.replace(
    'import { jobService } from "../../../api/jobService";',
    'import { useNavigate } from "react-router-dom";\nimport { openJobPurchaseOrderDraft, JobShortageLine } from "../../../lib/jobPurchaseOrderDraft";\nimport { jobService } from "../../../api/jobService";'
)

# 2. State & Hooks
content = content.replace(
    'const [saving, setSaving] = useState(false);',
    'const [saving, setSaving] = useState(false);\n  const [haltJob, setHaltJob] = useState(false);\n  const navigate = useNavigate();'
)

# 3. handleSubmit destroyed validation & payload
handle_submit_old = '''    for (const row of destroyed) {
      const max = rows.find((r) => r.componentItemId === row.componentItemId)?.remainingOnJob ?? 0;
      if (row.quantity > max) {
        toast.error(Destroyed quantity cannot exceed  still on this job);
        return;
      }
      if (stockStatus[row.componentItemId] && row.replacementQuantity > 0 && !row.grnItemId) {
        toast.error("Select a GRN for replacement items that are in stock");
        return;
      }
    }

    setSaving(true);
    try {
      const res = await jobService.submitComponentCondition(job.id, { destroyed });
      toast.success(res.message || "Destroyed components recorded");
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to record destroyed components");
    } finally {
      setSaving(false);
    }'''

handle_submit_new = '''    const shortageLines: JobShortageLine[] = [];
    let hasValidationErrors = false;

    for (const row of destroyed) {
      const max = rows.find((r) => r.componentItemId === row.componentItemId)?.remainingOnJob ?? 0;
      if (row.quantity > max) {
        toast.error(Destroyed quantity cannot exceed  still on this job);
        hasValidationErrors = true;
        continue;
      }

      if (row.replacementQuantity > 0) {
        const inStock = stockStatus[row.componentItemId];
        if (inStock) {
          if (!row.grnItemId) {
            toast.error("Select a GRN for replacement items that are in stock");
            hasValidationErrors = true;
            continue;
          }
          const options = grnOptions[row.componentItemId] || [];
          const selectedGrn = options.find((g) => g.id === row.grnItemId);
          if (selectedGrn && row.replacementQuantity > selectedGrn.remainingQty) {
            toast.error(Requested  but only  available in selected GRN.);
            hasValidationErrors = true;
            continue;
          }
        } else {
          const name = rows.find((r) => r.componentItemId === row.componentItemId)?.componentItemName || "Item";
          shortageLines.push({
            componentItemId: row.componentItemId,
            componentName: name,
            quantity: row.replacementQuantity,
          });
        }
      }
    }

    if (hasValidationErrors) return;

    const finalDestroyed = destroyed.map(d => {
      if (!stockStatus[d.componentItemId]) {
        return { ...d, replacementQuantity: 0 };
      }
      return d;
    });

    setSaving(true);
    try {
      const res = await jobService.submitComponentCondition(job.id, { destroyed: finalDestroyed, haltJob });
      toast.success(res.message || "Destroyed components recorded");
      onSuccess();
      
      if (shortageLines.length > 0) {
        openJobPurchaseOrderDraft({
          jobId: job.id,
          jobNumber: job.job_number,
          quantity: 1,
          shortageLines,
        });
        navigate("/purchase-orders/new?multi_shortage=1");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to record destroyed components");
    } finally {
      setSaving(false);
    }'''
content = content.replace(handle_submit_old, handle_submit_new)

# 4. Halt Job UI
halt_ui = '''      {isCompleted && mode === "destroyed" && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          This job has ended. The destroy task cannot happen.
        </div>
      )}'''
halt_ui_new = halt_ui + '''

      {!isCompleted && mode === "destroyed" && (
        <div className="flex items-center gap-2 mb-4 bg-red-50 p-3 rounded-lg border border-red-100">
          <input 
            type="checkbox" 
            id="haltJob" 
            checked={haltJob} 
            onChange={(e) => setHaltJob(e.target.checked)} 
            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-600"
          />
          <label htmlFor="haltJob" className="text-sm font-semibold text-red-900 cursor-pointer flex-1">
            Halt job pending replacement
          </label>
        </div>
      )}'''
content = content.replace(halt_ui, halt_ui_new)

# 5. Pooled PO text update
po_text_old = '''<span>
                                Not enough stock in warehouse. Confirming will raise a purchase order for this
                                component. The job will continue in progress.
                              </span>'''
po_text_new = '''<span>
                                Not enough stock in warehouse. Confirming will generate a single pooled Purchase Order for all shortages.
                              </span>'''
content = content.replace(po_text_old, po_text_new)

# 6. Reallocate History Text Update (informational)
history_realloc_old = '''<p className="text-xs text-gray-500 mt-0.5">
                    {entry.conditionType === "reusable" ? "Returned to warehouse" : "Marked destroyed"} A{" "}
                    {formatHistoryDate(entry.createdAt)}
                  </p>'''
history_realloc_new = '''<p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">
                    <span>
                      {entry.conditionType === "reusable" ? "Returned to warehouse" : "Marked destroyed"} ·{" "}
                      {formatHistoryDate(entry.createdAt)}
                    </span>
                    {entry.conditionType === "destroyed" && (
                       <span className="text-blue-600 cursor-help" title="To replace destroyed materials, use 'Allocate Stock' on the Job Detail page.">(Pending Reallocation)</span>
                    )}
                  </p>'''
# The original has "A", need to use regex
content = re.sub(r'<p className="text-xs text-gray-500 mt-0.5">\s*\{entry\.conditionType === "reusable" \? "Returned to warehouse" : "Marked destroyed"\} .*?\{formatHistoryDate\(entry\.createdAt\)\}\s*</p>', 
'''<p className="text-xs text-gray-500 mt-0.5 flex items-center gap-2">
                    <span>
                      {entry.conditionType === "reusable" ? "Returned to warehouse" : "Marked destroyed"} ·{" "}
                      {formatHistoryDate(entry.createdAt)}
                    </span>
                    {entry.conditionType === "destroyed" && (
                       <span className="text-blue-600 cursor-help" title="To replace destroyed materials, use 'Allocate Stock' on the Job Detail page.">(Requires Reallocation)</span>
                    )}
                  </p>''', content, flags=re.DOTALL)


with open('d:/Digiamplify/backup/mrpsystem/frontend/src/components/jobs/detail/JobComponentConditionModal.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

print("Done")
