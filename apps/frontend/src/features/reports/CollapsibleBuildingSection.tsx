import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Box, Chip, Collapse, IconButton, Paper, Stack, Typography } from '@mui/material';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface CollapsibleBuildingSectionProps {
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  countLabel: string;
  headerRight?: ReactNode;
  expanded?: boolean;
  onToggle?: () => void;
  defaultExpanded?: boolean;
  children: ReactNode;
}

/** Standardized collapsible per-building report section card. */
export function CollapsibleBuildingSection({
  buildingId,
  buildingName,
  buildingCode,
  countLabel,
  headerRight,
  expanded: controlledExpanded,
  onToggle,
  defaultExpanded = true,
  children,
}: CollapsibleBuildingSectionProps) {
  const { t } = useTranslation('reports');
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);

  const isControlled = controlledExpanded !== undefined;
  const expanded = isControlled ? controlledExpanded : uncontrolledExpanded;

  const handleToggle = () => {
    if (onToggle) {
      onToggle();
    }
    if (!isControlled) {
      setUncontrolledExpanded((prev) => !prev);
    }
  };

  return (
    <Paper variant="outlined" data-building-id={buildingId} sx={{ overflow: 'hidden' }}>
      <Box
        sx={{
          px: 2,
          py: 1.5,
          bgcolor: 'action.hover',
          borderBottom: expanded ? 1 : 0,
          borderColor: 'divider',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
          useFlexGap
        >
          <IconButton
            size="small"
            onClick={handleToggle}
            aria-expanded={expanded}
            aria-label={t('management.buildingSummary.toggleAria', { name: buildingName })}
          >
            {expanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
          </IconButton>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {buildingName}
          </Typography>
          <Chip
            size="small"
            variant="outlined"
            label={buildingCode}
            sx={{ fontFamily: 'monospace', height: 22 }}
          />
          <Typography variant="caption" color="text.secondary" className="tabular-nums">
            {countLabel}
          </Typography>
        </Stack>

        {headerRight ? (
          <Stack
            direction="row"
            spacing={2}
            sx={{ alignItems: 'center', flexWrap: 'wrap' }}
            useFlexGap
          >
            {headerRight}
          </Stack>
        ) : null}
      </Box>

      <Collapse in={expanded} unmountOnExit={false}>
        <Box sx={{ p: 2 }}>{children}</Box>
      </Collapse>
    </Paper>
  );
}
