const crypto = require('crypto');

function createPrismaError(code, message, target) {
    const err = new Error(message);
    err.code = code;
    if (target) err.meta = { target };
    return err;
}

function compareValues(a, b) {
    if (a === b) return 0;
    if (a === null || a === undefined) return -1;
    if (b === null || b === undefined) return 1;
    if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b));
}

function applySelect(row, select) {
    if (!row || !select) return row ? { ...row } : null;
    const out = {};
    for (const [k, v] of Object.entries(select)) {
        if (v) out[k] = row[k];
    }
    return out;
}

function createMockPrisma() {
    const stores = {
        user: new Map(),
        refreshToken: new Map(),
        project: new Map(),
        form: new Map(),
        formField: new Map(),
        submission: new Map(),
        notificationLog: new Map(),
        webhookEndpoint: new Map(),
        webhookDelivery: new Map(),
        auditLog: new Map(),
    };

    function matchesCondition(actual, cond) {
        if (cond === undefined) return true;
        if (cond === null) return actual === null || actual === undefined;
        if (typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
            if ('not' in cond) {
                if (cond.not === null) return actual !== null && actual !== undefined;
                if (actual === cond.not) return false;
            }
            if ('in' in cond) {
                if (!Array.isArray(cond.in) || !cond.in.includes(actual)) return false;
            }
            if ('gt' in cond && !(compareValues(actual, cond.gt) > 0)) return false;
            if ('gte' in cond && !(compareValues(actual, cond.gte) >= 0)) return false;
            if ('lt' in cond && !(compareValues(actual, cond.lt) < 0)) return false;
            if ('lte' in cond && !(compareValues(actual, cond.lte) <= 0)) return false;
            return true;
        }
        return actual === cond;
    }

    function matchesWhere(modelName, row, where) {
        if (!where) return true;
        for (const [key, val] of Object.entries(where)) {
            if (val === undefined) continue;
            if (key === 'OR' && Array.isArray(val)) {
                if (!val.some((sub) => matchesWhere(modelName, row, sub))) return false;
                continue;
            }
            if (key === 'AND' && Array.isArray(val)) {
                if (!val.every((sub) => matchesWhere(modelName, row, sub))) return false;
                continue;
            }
            if (modelName === 'form' && key === 'project' && val && typeof val === 'object') {
                const project = stores.project.get(row.project_id);
                if (!project || !matchesWhere('project', project, val)) return false;
                continue;
            }
            if (!matchesCondition(row[key], val)) return false;
        }
        return true;
    }

    function sortRows(rows, orderBy) {
        if (!orderBy) return rows;
        const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];
        return [...rows].sort((a, b) => {
            for (const clause of clauses) {
                for (const [field, dir] of Object.entries(clause)) {
                    const cmp = compareValues(a[field], b[field]);
                    if (cmp !== 0) return dir === 'desc' ? -cmp : cmp;
                }
            }
            return 0;
        });
    }

    function applyUpdateData(row, data) {
        const next = { ...row };
        for (const [key, val] of Object.entries(data)) {
            if (val === undefined) continue;
            if (val && typeof val === 'object' && !(val instanceof Date) && !Array.isArray(val) && 'increment' in val) {
                next[key] = (Number(next[key]) || 0) + Number(val.increment);
            } else {
                next[key] = val;
            }
        }
        if ('updated_at' in next) {
            next.updated_at = new Date();
        }
        return next;
    }

    function makeModel(modelName, defaultsFn, uniqueChecks = []) {
        const store = stores[modelName];

        function checkUnique(candidate, ignoreId = null) {
            for (const { fields, message } of uniqueChecks) {
                for (const existing of store.values()) {
                    if (ignoreId && existing.id === ignoreId) continue;
                    const conflict = fields.every((f) => existing[f] === candidate[f]);
                    if (conflict) {
                        throw createPrismaError('P2002', message, fields);
                    }
                }
            }
        }

        function createRecord(rawData) {
            const now = new Date();
            const record = {
                id: rawData.id || crypto.randomUUID(),
                created_at: rawData.created_at || now,
                updated_at: rawData.updated_at || now,
                ...defaultsFn(),
                ...rawData,
            };

            let nestedFields = null;
            if (modelName === 'form' && record.formFields && Array.isArray(record.formFields.create)) {
                nestedFields = record.formFields.create;
                delete record.formFields;
            }

            checkUnique(record);
            store.set(record.id, record);

            if (nestedFields) {
                for (const fieldData of nestedFields) {
                    modelApi.formField.create({
                        data: { ...fieldData, form_id: record.id },
                    });
                }
            }

            return record;
        }

        return {
            async findUnique({ where, select } = {}) {
                if (!where) return null;
                if (where.id && Object.keys(where).length === 1) {
                    const found = store.get(where.id) || null;
                    return applySelect(found, select);
                }
                for (const row of store.values()) {
                    if (matchesWhere(modelName, row, where)) {
                        return applySelect(row, select);
                    }
                }
                return null;
            },

            async findFirst({ where, select, orderBy } = {}) {
                const rows = sortRows(
                    Array.from(store.values()).filter((row) => matchesWhere(modelName, row, where)),
                    orderBy,
                );
                return applySelect(rows[0] || null, select);
            },

            async findMany({ where, select, orderBy, skip, take, cursor } = {}) {
                let rows = sortRows(
                    Array.from(store.values()).filter((row) => matchesWhere(modelName, row, where)),
                    orderBy,
                );
                if (cursor && cursor.id) {
                    const idx = rows.findIndex((r) => r.id === cursor.id);
                    if (idx !== -1) rows = rows.slice(idx);
                }
                const start = typeof skip === 'number' ? skip : 0;
                const end = typeof take === 'number' ? start + take : undefined;
                return rows.slice(start, end).map((r) => applySelect(r, select));
            },

            async create({ data, select } = {}) {
                const created = createRecord(data || {});
                return applySelect(created, select);
            },

            async update({ where, data, select } = {}) {
                const target = await this.findUnique({ where });
                if (!target) {
                    throw createPrismaError('P2025', `Record not found in ${modelName}`);
                }
                const existing = store.get(target.id);
                const updated = applyUpdateData(existing, data || {});
                checkUnique(updated, existing.id);
                store.set(existing.id, updated);
                return applySelect(updated, select);
            },

            async updateMany({ where, data } = {}) {
                let count = 0;
                for (const [id, row] of store.entries()) {
                    if (matchesWhere(modelName, row, where)) {
                        const updated = applyUpdateData(row, data || {});
                        store.set(id, updated);
                        count += 1;
                    }
                }
                return { count };
            },

            async delete({ where } = {}) {
                const target = await this.findUnique({ where });
                if (!target) {
                    throw createPrismaError('P2025', `Record not found in ${modelName}`);
                }
                store.delete(target.id);
                return target;
            },

            async deleteMany({ where } = {}) {
                let count = 0;
                for (const [id, row] of store.entries()) {
                    if (matchesWhere(modelName, row, where)) {
                        store.delete(id);
                        count += 1;
                    }
                }
                return { count };
            },

            async count({ where } = {}) {
                let total = 0;
                for (const row of store.values()) {
                    if (matchesWhere(modelName, row, where)) total += 1;
                }
                return total;
            },

            async aggregate({ where, _max } = {}) {
                const rows = Array.from(store.values()).filter((row) => matchesWhere(modelName, row, where));
                const result = {};
                if (_max) {
                    result._max = {};
                    for (const field of Object.keys(_max)) {
                        if (!_max[field]) continue;
                        let maxVal = null;
                        for (const row of rows) {
                            if (row[field] !== null && row[field] !== undefined) {
                                if (maxVal === null || compareValues(row[field], maxVal) > 0) {
                                    maxVal = row[field];
                                }
                            }
                        }
                        result._max[field] = maxVal;
                    }
                }
                return result;
            },
        };
    }

    const modelApi = {
        user: makeModel(
            'user',
            () => ({ deleted_at: null, scheduled_purge_at: null }),
            [{ fields: ['email'], message: 'Email already exists' }],
        ),
        refreshToken: makeModel('refreshToken', () => ({ revoked_at: null })),
        project: makeModel('project', () => ({ deleted_at: null })),
        form: makeModel(
            'form',
            () => ({ is_active: true, deleted_at: null, notification_email: null, config: {} }),
            [
                { fields: ['slug'], message: 'Slug already exists' },
                { fields: ['api_key'], message: 'API key already exists' },
            ],
        ),
        formField: makeModel(
            'formField',
            () => ({ required: false, options: null, placeholder: null, position: 0, deleted_at: null }),
            [{ fields: ['form_id', 'key'], message: 'Field key already exists on form' }],
        ),
        submission: makeModel('submission', () => ({ deleted_at: null })),
        notificationLog: makeModel('notificationLog', () => ({
            status: 'PENDING',
            attempts: 0,
            last_error: null,
            sent_at: null,
        })),
        webhookEndpoint: makeModel('webhookEndpoint', () => ({
            events: ['submission.created'],
            is_active: true,
        })),
        webhookDelivery: makeModel('webhookDelivery', () => ({
            status: 'PENDING',
            attempts: 0,
            response_status_code: null,
            delivered_at: null,
        })),
        auditLog: makeModel('auditLog', () => ({ user_id: null })),
        $connect: async () => {},
        $disconnect: async () => {},
        $queryRaw: async () => [{ '?column?': 1 }],
        $transaction: async (arg) => {
            if (typeof arg === 'function') return arg(modelApi);
            if (Array.isArray(arg)) return Promise.all(arg);
            return arg;
        },
    };

    return modelApi;
}

module.exports = { createMockPrisma };
