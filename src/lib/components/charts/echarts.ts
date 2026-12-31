import { BarChart, CustomChart, LineChart } from 'echarts/charts';
import { GridComponent, MarkAreaComponent, TooltipComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';

// Only the parts in use, so that the page stays light. SVG lets colours follow the page's theme.
use([
	BarChart,
	CustomChart,
	LineChart,
	GridComponent,
	MarkAreaComponent,
	TooltipComponent,
	SVGRenderer
]);

export { init };
