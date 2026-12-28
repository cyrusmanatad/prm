import { stages } from '@weavdash/ui/stage';

export const stageName = (value: string) => stages.find((stage) => stage.value === value)?.label ?? value;
