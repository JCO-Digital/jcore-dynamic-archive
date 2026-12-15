const variations = [
	{
		name: 'related',
		title: 'Related Posts (JCORE)',
		icon: {
			src: (
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="24"
					height="24"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.5"
					strokeLinecap="round"
					strokeLinejoin="round"
					className="lucide lucide-cable-icon lucide-cable"
				>
					<path
						d="M17 21v-2a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1"
						fill="none"
					/>
					<path
						d="M19 15V6.5a1 1 0 0 0-7 0v11a1 1 0 0 1-7 0V9"
						fill="none"
					/>
					<path d="M21 21v-2h-4" fill="none" />
					<path d="M3 5h4V3" fill="none" />
					<path
						d="M7 5a1 1 0 0 1 1 1v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1V3"
						fill="none"
					/>
				</svg>
			),
		},
		isActive: [ 'related' ],
		description: 'Related posts block',
		attributes: {
			related: true,
		},
		scope: [ 'inserter', 'transform' ],
	},
];

export default variations;
