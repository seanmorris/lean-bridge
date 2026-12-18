/** @file Run three virtual queues against identical availability. */
/**
 * Advance each policy until every client succeeds or expires.
 *
 * @param api Generated scheduling functions.
 * @param root0 Virtual workload.
 * @param root0.clients Number of jobs.
 * @param root0.capacity Service slots per tick.
 * @param root0.outage Recovery tick.
 * @param root0.seed Random stream input.
 * @param root0.limit Maximum attempts.
 */
export function simulate(api, { clients, capacity, outage, seed, limit })
{
	const rng = () => {
		seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
		return seed;
	};
	const results = [];
	for(let policy = 0; policy < 3; policy++)
	{
		const schedule = Array.from({ length: clients }, () => ({ time: 0, attempt: 0 }));
		const frames = [];
		let done = 0
			,expired = 0
			,total = 0;
		for(let t = 0; done + expired < clients; t++)
		{
			let hits = 0
				,available = t >= outage ? capacity : 0;
			for(const job of schedule)
				if(job.time === t)
				{
					hits++;
					if(available)
					{
						available--;
						done++;
					} else if(job.attempt + 1 === limit) expired++;
					else
					{
						job.time
							+= policy === 0
								? 1
								: policy === 1
									? api.ceiling_ms(2, 32, job.attempt)
									: api.delay(2, 32, job.attempt, rng());
						job.attempt++;
					}
				}
			total += hits;
			frames.push({ hits, total, done, expired });
		}
		results.push(frames);
	}
	return results;
}
