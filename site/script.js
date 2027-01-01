// The small Today panel. As in the app, a usual item can be taken off and then given.
for (const meal of document.querySelectorAll('.meal')) {
	meal.addEventListener('click', () => {
		meal.dataset.state = meal.dataset.state === 'off' ? 'given' : 'off';
		meal.setAttribute('aria-pressed', String(meal.dataset.state !== 'off'));
	});
}
for (const count of document.querySelectorAll('.count')) {
	const value = count.querySelector('output');
	const [less, more] = count.querySelectorAll('button');
	less.addEventListener('click', () => (value.value = Math.max(0, Number(value.value) - 1)));
	more.addEventListener('click', () => (value.value = Number(value.value) + 1));
}
for (const episode of document.querySelectorAll('.episodes button')) {
	episode.addEventListener('click', () => {
		episode.setAttribute('aria-pressed', String(episode.ariaPressed !== 'true'));
	});
}

// The eyes of the cat follow the pointer.
const cat = document.querySelector('.cat');
const pupils = document.getElementById('pupils');
const still = matchMedia('(prefers-reduced-motion: reduce)');
addEventListener('pointermove', (event) => {
	const box = cat.getBoundingClientRect();
	if (still.matches || box.bottom < 0) return;
	const look = (distance, most) => Math.max(-most, Math.min(most, (distance / 400) * most));
	const x = look(event.clientX - box.left - box.width / 2, 1.2);
	const y = look(event.clientY - box.top - box.height / 2, 0.8);
	pupils.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
});
