/// Pointy-top hex grid without wrap. Odd rows are shifted right by half a cell.
#[derive(Clone, Copy, Debug)]
pub struct Grid {
    size: i32,
}

const EVEN_ROW: [(i32, i32); 6] = [(1, 0), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1)];
const ODD_ROW: [(i32, i32); 6] = [(1, 0), (1, -1), (0, -1), (-1, 0), (0, 1), (1, 1)];

impl Grid {
    pub fn new(size: u16) -> Self {
        Self {
            size: i32::from(size),
        }
    }

    pub fn cells(self) -> usize {
        (self.size * self.size) as usize
    }

    fn row_col(self, cell: usize) -> (i32, i32) {
        (cell as i32 / self.size, cell as i32 % self.size)
    }

    pub fn neighbours(self, cell: usize) -> impl Iterator<Item = usize> {
        (0..6).filter_map(move |direction| self.neighbour(cell, direction))
    }

    /// Directions run counter-clockwise from east; 6 and above have no neighbour.
    pub fn neighbour(self, cell: usize, direction: usize) -> Option<usize> {
        let (row, col) = self.row_col(cell);
        let offsets = if row % 2 == 0 { EVEN_ROW } else { ODD_ROW };
        let (dc, dr) = offsets.get(direction)?;
        let (r, c) = (row + dr, col + dc);
        let inside = (0..self.size).contains(&r) && (0..self.size).contains(&c);
        inside.then_some((r * self.size + c) as usize)
    }

    pub fn distance(self, a: usize, b: usize) -> u32 {
        let axial = |cell| {
            let (row, col) = self.row_col(cell);
            (col - (row - (row & 1)) / 2, row)
        };
        let ((aq, ar), (bq, br)) = (axial(a), axial(b));
        let (dq, dr) = (aq - bq, ar - br);
        ((dq.abs() + dr.abs() + (dq + dr).abs()) / 2) as u32
    }
}
