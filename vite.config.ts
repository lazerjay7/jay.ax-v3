import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { imagetools } from 'vite-imagetools';

export default defineConfig({
	plugins: [
		imagetools({ include: /\.(jpe?g|png|webp|avif)\?w=/i }), // smaller copies of the car photos: see photos.ts
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// A small Node server: the page itself is prebuilt, the guestbook and Discord login run live.
			adapter: adapter()
		})
	]
});
