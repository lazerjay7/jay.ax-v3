import { BIRTHDAY } from '$app/env/private';
import { timezone } from '#lib/content.ts';

/** Exact age in years, such as 19.5. It turns whole at midnight on the birthday itself. Handles leap years, but not the existential dread. */
export function age(now = new Date()) {
	const local = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, dateStyle: 'short', timeStyle: 'medium' }).format(now); // 2026-12-23 03:20:00
	const at = Date.parse(`${local.replace(' ', 'T')}Z`) + now.getMilliseconds();
	const [year, month, day] = BIRTHDAY.split('-').map(Number);
	const birthday = (y: number) => Date.UTC(y, month - 1, day);
	const thisYear = Number(local.slice(0, 4));
	const last = at < birthday(thisYear) ? thisYear - 1 : thisYear;
	return last - year + (at - birthday(last)) / (birthday(last + 1) - birthday(last));
}
