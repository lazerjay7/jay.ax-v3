import { error } from '@sveltejs/kit';
import { hasMusic } from '#lib/content.ts';

// Until a ListenBrainz username is filled in, this page doesn't exist, so there is nothing to prebuild.
export const prerender = hasMusic;

export const load = () => {
	if (!hasMusic) error(404, 'Not found');
};
