/** Original decorative drawings: clothes with faces. Always hidden from screen readers. */
const INK = "#343433";
const BLUE = "#7cc4ff";
const DEEP = "#4eaeff";
const RED = "#ff5413";
const SUN = "#ffcf7a";
const GOLD = "#f5b544";
const GREEN = "#45c77f";
const SAND = "#efe9dd";
const CLAY = "#e2d8c7";

function Face({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
	return (
		<g transform={`translate(${x} ${y}) scale(${s})`}>
			<ellipse cx="-19" cy="0" rx="8" ry="10.5" fill={INK} />
			<ellipse cx="19" cy="0" rx="8" ry="10.5" fill={INK} />
			<path
				d="M-9 19q9 10 18 0"
				fill="none"
				stroke={INK}
				strokeWidth="5"
				strokeLinecap="round"
			/>
		</g>
	);
}

/** Closed, listening eyes. */
function Calm({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
	return (
		<g
			transform={`translate(${x} ${y}) scale(${s})`}
			fill="none"
			stroke={INK}
			strokeWidth="5.5"
			strokeLinecap="round"
		>
			<path d="M-27 0q8 9 16 0M11 0q8 9 16 0M-8 15q8 8 16 0" />
		</g>
	);
}

function Star({
	x,
	y,
	s = 1,
	fill = SUN,
}: {
	x: number;
	y: number;
	s?: number;
	fill?: string;
}) {
	return (
		<path
			transform={`translate(${x} ${y}) scale(${s})`}
			fill={fill}
			d="M0-16C2-6 6-2 16 0 6 2 2 6 0 16-2 6-6 2-16 0-6-2-2-6 0-16Z"
		/>
	);
}

function ShirtButton({
	x,
	y,
	r,
	fill,
	hole = "#fff",
}: {
	x: number;
	y: number;
	r: number;
	fill: string;
	hole?: string;
}) {
	const d = r * 0.3;
	return (
		<g transform={`translate(${x} ${y})`}>
			<circle r={r} fill={fill} />
			{[
				[-d, -d],
				[d, -d],
				[-d, d],
				[d, d],
			].map(([cx, cy]) => (
				<circle key={`${cx}${cy}`} cx={cx} cy={cy} r={r * 0.13} fill={hole} />
			))}
		</g>
	);
}

const limb = {
	fill: "none",
	stroke: INK,
	strokeWidth: 14,
	strokeLinecap: "round",
} as const;
const boot = { fill: "none", strokeWidth: 16, strokeLinecap: "round" } as const;

/** Left of the hero: a T-shirt out for a walk. */
export function ArtLeft({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 460 480" className={className} aria-hidden="true">
			<circle cx="318" cy="112" r="64" fill="#f6f4ef" />
			<circle cx="62" cy="398" r="62" fill="#f6f4ef" />
			<circle cx="296" cy="318" r="60" fill="#f6f4ef" />
			<g className="nyx-pop">
				<path d="M112 300q-26 30-52 34" {...limb} />
				<path d="M274 288q28 2 44-26" {...limb} />
				<path d="M166 362q2 34-20 58" {...limb} />
				<path d="M226 362q14 28 8 60" {...limb} />
				<path d="M146 420l-14 8" stroke={SUN} {...boot} />
				<path d="M234 422l18 6" stroke={SUN} {...boot} />
				<g transform="rotate(-7 195 240)">
					<path
						d="M132 112c-30 6-58 26-80 56-8 11-6 24 4 32l36 28c8 6 16 4 22-2v124c0 14 10 24 24 24h116c14 0 24-10 24-24V226c6 6 14 8 22 2l36-28c10-8 12-21 4-32-22-30-50-50-80-56-14 24-34 34-64 34s-50-10-64-34Z"
						fill={BLUE}
					/>
					<path
						d="M132 112c14 24 34 34 64 34s50-10 64-34l-18-4c-10 14-24 20-46 20s-36-6-46-20Z"
						fill={DEEP}
					/>
					<rect x="150" y="196" width="92" height="92" rx="16" fill={DEEP} />
					<Face x={196} y={234} s={1.05} />
				</g>
			</g>
			<g className="nyx-pop">
				<ShirtButton x={70} y={74} r={24} fill={GREEN} />
				<ShirtButton x={384} y={300} r={34} fill={SUN} hole={GOLD} />
				<ShirtButton x={206} y={456} r={20} fill={RED} />
				<ShirtButton x={18} y={246} r={16} fill={RED} />
				<ShirtButton x={300} y={432} r={12} fill={DEEP} />
			</g>
			{/* A clothes hanger */}
			<g className="nyx-pop">
				<g
					transform="rotate(14 370 96)"
					fill="none"
					stroke={GOLD}
					strokeWidth="11"
					strokeLinecap="round"
					strokeLinejoin="round"
				>
					<path d="M370 98V84c14-4 18-26 0-30-10-2-17 5-17 14" />
					<path d="M370 98l58 36c8 6 4 15-5 15H317c-9 0-13-9-5-15Z" />
				</g>
			</g>
			{/* A thread spool */}
			<g className="nyx-pop">
				<g transform="rotate(-12 392 400)">
					<rect x="368" y="372" width="48" height="56" rx="6" fill={RED} />
					<path
						d="M368 386h48M368 400h48M368 414h48"
						stroke="#fff"
						strokeOpacity=".45"
						strokeWidth="4"
					/>
					<rect x="358" y="360" width="68" height="14" rx="7" fill={CLAY} />
					<rect x="358" y="426" width="68" height="14" rx="7" fill={CLAY} />
				</g>
			</g>
			<Star x={250} y={56} fill={SUN} />
			<Star x={330} y={214} s={1.25} fill={SUN} />
			<Star x={424} y={218} s={0.8} fill={SAND} />
			<Star x={118} y={42} s={0.6} fill={CLAY} />
			<Star x={92} y={446} s={0.8} fill={SUN} />
			<Star x={338} y={456} s={1.1} fill={SAND} />
			<circle cx="416" cy="244" r="9" fill={CLAY} />
		</svg>
	);
}

/** Right of the hero: a listening moon, a sock and a hat. */
export function ArtRight({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 460 480" className={className} aria-hidden="true">
			<circle cx="128" cy="236" r="62" fill="#f6f4ef" />
			<circle cx="352" cy="330" r="64" fill="#f6f4ef" />
			{/* Moon with headphones */}
			<g className="nyx-pop">
				<path d="M286 236l-14 34" {...limb} />
				<path d="M334 238l18 30" {...limb} />
				<path d="M272 270l-14 4" stroke={GREEN} {...boot} />
				<path d="M352 268l14 2" stroke={GREEN} {...boot} />
				<circle cx="312" cy="166" r="76" fill={SUN} />
				<circle cx="286" cy="122" r="10" fill={GOLD} opacity=".55" />
				<circle cx="342" cy="212" r="13" fill={GOLD} opacity=".55" />
				<path
					d="M236 170a76 76 0 0 1 152 0"
					fill="none"
					stroke={INK}
					strokeWidth="13"
				/>
				<rect x="222" y="150" width="28" height="50" rx="14" fill={RED} />
				<rect x="374" y="150" width="28" height="50" rx="14" fill={RED} />
				<Calm x={312} y={168} />
			</g>
			{/* Sound waves */}
			<g
				className="nyx-pop"
				fill="none"
				stroke={DEEP}
				strokeWidth="9"
				strokeLinecap="round"
			>
				<path d="M196 158q-10 16 0 34M176 146q-18 28 0 58M156 134q-26 40 0 82" />
			</g>
			{/* Sock */}
			<g className="nyx-pop">
				<g transform="rotate(8 96 330)">
					<path
						d="M66 256h62v78c0 8 4 13 11 17l24 14c22 13 14 47-13 47H98c-20 0-32-14-32-32Z"
						fill={GREEN}
					/>
					<rect x="60" y="244" width="74" height="26" rx="10" fill={RED} />
					<Face x={97} y={312} s={0.66} />
					<path
						d="M150 364q14 12 10 32"
						stroke="#2fa866"
						strokeWidth="7"
						fill="none"
						strokeLinecap="round"
					/>
				</g>
			</g>
			{/* Beanie */}
			<g className="nyx-pop">
				<path d="M284 432l-6 26M340 432l10 24" {...limb} strokeWidth={11} />
				<path d="M254 404c0-44 24-76 58-76s58 32 58 76Z" fill={RED} />
				<circle cx="312" cy="322" r="16" fill={SUN} />
				<rect x="244" y="394" width="136" height="38" rx="17" fill="#ff7d49" />
				<Calm x={312} y={372} s={0.8} />
			</g>
			{/* Tape measure */}
			<g className="nyx-pop">
				<g transform="rotate(-8 120 82)">
					<rect x="60" y="56" width="122" height="34" rx="9" fill={BLUE} />
					<path
						d="M76 56v14M92 56v9M108 56v14M124 56v9M140 56v14M156 56v9"
						stroke="#fff"
						strokeWidth="5"
						strokeLinecap="round"
					/>
				</g>
			</g>
			<g className="nyx-pop">
				<circle cx="222" cy="64" r="28" fill={SAND} />
				<path
					d="M210 64l9 9 16-17"
					fill="none"
					stroke={GREEN}
					strokeWidth="9"
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
				<ShirtButton x={418} y={84} r={26} fill={GREEN} />
				<ShirtButton x={430} y={392} r={24} fill={DEEP} />
				<ShirtButton x={22} y={414} r={15} fill={SUN} hole={GOLD} />
				<ShirtButton x={36} y={186} r={17} fill={RED} />
			</g>
			<Star x={30} y={96} fill={SAND} />
			<Star x={286} y={44} s={0.9} />
			<Star x={412} y={272} s={1.1} />
			<Star x={214} y={300} s={0.9} />
			<Star x={212} y={428} s={1.2} fill={SAND} />
			<circle cx="236" cy="258" r="9" fill={CLAY} />
		</svg>
	);
}

/** Closing scene: clothes drying on a line at night's edge. */
export function ArtLine({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 520 240" className={className} aria-hidden="true">
			<ellipse cx="410" cy="212" rx="92" ry="12" fill={GREEN} />
			<path
				d="M28 212a42 42 0 0 1 58-38 52 52 0 0 1 96 16 24 24 0 0 1 8 22Z"
				fill={GREEN}
			/>
			<path
				d="M20 66Q200 116 500 52"
				fill="none"
				stroke={CLAY}
				strokeWidth="7"
				strokeLinecap="round"
			/>
			<g transform="translate(74 82)">
				<path
					d="M0 0h42v46c0 5 3 8 7 10l14 8c14 8 9 29-9 29H20C8 93 0 85 0 74Z"
					fill={RED}
				/>
				<rect x="-4" y="-6" width="50" height="16" rx="6" fill={SUN} />
			</g>
			<g transform="translate(196 90)">
				<path
					d="M18 0C6 4-6 14-16 28l24 20 8-7v58c0 6 4 10 10 10h50c6 0 10-4 10-10V41l8 7 24-20C108 14 96 4 84 0 78 10 66 14 51 14S24 10 18 0Z"
					fill={BLUE}
				/>
				<Calm x={51} y={56} s={0.66} />
			</g>
			<g>
				<path
					d="M386 178q-16 14-34 12M434 178q18 14 34 10"
					{...limb}
					strokeWidth={11}
				/>
				<circle cx="410" cy="140" r="56" fill={SUN} />
				<circle cx="386" cy="112" r="7" fill={GOLD} opacity=".55" />
				<path
					d="M354 142a56 56 0 0 1 112 0"
					fill="none"
					stroke={INK}
					strokeWidth="10"
				/>
				<rect x="343" y="128" width="21" height="37" rx="10" fill={RED} />
				<rect x="456" y="128" width="21" height="37" rx="10" fill={RED} />
				<Face x={410} y={138} s={0.72} />
			</g>
			<Star x={330} y={36} s={0.8} />
			<Star x={164} y={44} s={0.9} fill={CLAY} />
			<Star x={492} y={108} s={0.7} fill={CLAY} />
		</svg>
	);
}

/** Nyx's mark: a crescent that is also an ear. */
export function Mark({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 24 24" className={className} aria-hidden="true">
			<path
				fill="currentColor"
				d="M13.6 1.8a10.3 10.3 0 1 0 8.6 14.6A8.6 8.6 0 0 1 13.6 1.800Z"
			/>
			<circle cx="17.600" cy="7.400" r="2.300" fill="currentColor" />
		</svg>
	);
}
