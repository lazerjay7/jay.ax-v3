<script lang="ts">
	import CarList from '#lib/CarList.svelte';
	import Page from '#lib/Page.svelte';
	import { pastCars, pastCarsIntro } from '#lib/content.ts';
</script>

<Page title="past cars" path="/past-cars" about="The cars Jay used to own." intro={pastCarsIntro}>
	<CarList cars={pastCars} />
	<a class="button quiet" href="/garage">Back to the garage</a>
</Page>

<style>
	a { margin-top: 3.5rem; }
</style>
