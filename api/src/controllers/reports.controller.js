import prisma from '../config/db.js';
import { createReportGenerator } from '../services/reportGenerator.service.js';
import { getCmvPeriodClosing } from './cmv.controller.js';
import { createSolidesReader } from '../services/solides.service.js';
import { createSolidesMyWorktime } from '../services/solidesMyWorktime.service.js';
import { createSolidesMySchedule } from '../services/solidesMySchedule.service.js';
import { createSolidesJourneyReport } from '../services/solidesJourneyReport.service.js';

const reader=createSolidesReader();
const journey=createSolidesJourneyReport({
  worktime:createSolidesMyWorktime({prisma,reader}),
  schedule:createSolidesMySchedule({prisma,reader})
});
async function readCmv({actor,from,to}) {
  let status=200,output;
  await getCmvPeriodClosing({user:actor,query:{startDate:from,endDate:to}},{
    status(code){status=code;return this},
    json(data){output=data;return data}
  });
  if(status!==200)throw Object.assign(new Error('CMV_UNAVAILABLE'),{status});
  return output;
}
export const generateReport=createReportGenerator({
  db:prisma,journey:(actor,query)=>journey.read(actor,query),cmv:readCmv
});