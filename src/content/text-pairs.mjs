// Keep Korean diagnostic fields stable and attach the language-independent source pair.
export function withTextPairs(object, fields) {
    const result = { ...object };
    for (const field of fields) {
        const pair = object[field];
        if (pair === undefined) continue;
        if (!pair || typeof pair.ko !== 'string' || typeof pair.en !== 'string')
            throw new TypeError('Missing bilingual content: ' + field);
        result[field] = pair.ko;
        result[field + 'Text'] = Object.freeze({ ko: pair.ko, en: pair.en });
    }
    return result;
}
