<script lang="ts">
	import CarList from '#lib/CarList.svelte';
	import Page from '#lib/Page.svelte';
	import { cars, projectNote } from '#lib/content.ts';
</script>

<Page title="garage" path="/garage" about="The cars Jay owns, with specs and photos.">
	<CarList {cars} />
	<div class="more">
		{#if projectNote}<p>{projectNote}</p>{/if}
		<a class="button" href="/past-cars">See my past cars</a>
	</div>
</Page>

<style>
	.more { display: grid; justify-items: start; gap: 1.5rem; margin-top: 3rem; }
</style>
