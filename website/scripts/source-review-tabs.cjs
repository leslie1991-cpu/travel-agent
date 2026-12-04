// Derived navigation views, never a second editable source or a migration.
// Formula cells reference Website Data live; no trip values are copied here.
const ref=column=>`'Website Data'!${column}2:${column}`;
const present=`${ref('A')}<>""`;
const sourceRow=`ARRAYFORMULA(IF(${present},"Website Data!A"&ROW(${ref('A')}),""))`;
function formula(columns,conditions){
 return `=IFNA(FILTER({${columns.map(ref).join(',')},${sourceRow}},${conditions.join(',')}),"")`;
}
function views(){return [
 {title:'Website Days',heading:'Day overview',note:'Linked review only · Edit the source shown in the last column. This view updates from Website Data; it does not replace it. Journey meals, split cards and expanded guides are indexed in Website Guide.',
  headers:['Date','Day','Heading','标题','Overview','概览','Stay','Recommendation','建议','Source row'],
  formula:formula(['A','B','C','S','D','T','E','W','X'],[present,`ARRAYFORMULA(IFERROR(VALUE(${ref('F')}),0))=1`]),
  widths:[112,48,200,160,280,260,200,280,260,160]},
 {title:'Website Stops',heading:'Source stop rows',note:'Linked review only · Edit Website Data at the source row shown. These are dated source rows, not every rendered card: journey meals, split cards and timing overlays remain in their original configurations. Use Website Guide to locate them.',
  headers:['Date','Order','Stop ID','Time','时间','Stop','地点','Type','类别','Details','详情','Source row'],
  formula:formula(['A','F','K','G','AC','H','U','I','AD','J','V'],[present]),
  widths:[112,52,200,120,120,240,180,100,100,320,280,160]}
];}
function operations(view){
 const sheet_title=view.title,end_col=view.headers.length;
 return [
  {type:'update_cells',sheet_title,start_row:0,start_col:0,rows:[[{value:view.heading}],[{value:view.note}],[],view.headers.map(value=>({value})),[{formula:view.formula}]]},
  {type:'merge_cells',sheet_title,start_row:0,end_row:1,start_col:0,end_col},
  {type:'merge_cells',sheet_title,start_row:1,end_row:3,start_col:0,end_col},
  {type:'format_cells',sheet_title,start_row:0,end_row:1000,start_col:0,end_col,font_family:'Arial',font_size:11,vertical_alignment:'TOP',wrap_strategy:'WRAP'},
  {type:'format_cells',sheet_title,start_row:0,end_row:1,start_col:0,end_col,bold:true,font_size:15,foreground_color:'#243A32'},
  {type:'format_cells',sheet_title,start_row:1,end_row:3,start_col:0,end_col,foreground_color:'#59665F',font_size:10},
  {type:'format_cells',sheet_title,start_row:3,end_row:4,start_col:0,end_col,bold:true,background_color:'#E8F0EC',foreground_color:'#243A32'},
  {type:'freeze',sheet_title,frozen_row_count:4,frozen_column_count:0},
  {type:'resize_dimension',sheet_title,dimension:'ROWS',start_index:0,end_index:1,pixel_size:30},
  {type:'resize_dimension',sheet_title,dimension:'ROWS',start_index:1,end_index:3,pixel_size:24},
  {type:'resize_dimension',sheet_title,dimension:'ROWS',start_index:3,end_index:4,pixel_size:28},
  ...view.widths.map((pixel_size,start_index)=>({type:'resize_dimension',sheet_title,dimension:'COLUMNS',start_index,end_index:start_index+1,pixel_size}))
 ];
}
module.exports={views,operations};
